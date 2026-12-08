// The center-reduction engine. All of it runs in the visitor's browser: the
// song is decoded there, the two versions are computed there and written as
// 16-bit PCM WAV there. No byte of audio leaves the device.

export type StemName = "reduced" | "center";

export type Stem = {
  blob: Blob;
  bytes: number;
  /** 120 buckets of the loudest sample, 0..1, for the waveform. */
  peaks: number[];
};

export type ReductionResult = {
  sampleRate: number;
  duration: number;
  frames: number;
  channels: number;
  isMono: boolean;
  /** True when the file decoded to no frames and one second of silence was written. */
  empty: boolean;
  reduced: Stem;
  center: Stem;
};

export type Stage = "reading" | "reducing" | "writing";

export class ReductionError extends Error {
  code: "not-audio" | "empty" | "decode";
  constructor(code: "not-audio" | "empty" | "decode") {
    super(code);
    this.code = code;
  }
}

const PEAKS = 120;
const CHUNK = 131072;
const AUDIO_EXT = /\.(mp3|wav|m4a|aac|ogg|oga|opus|flac|webm|aiff?)$/i;

function wavHeader(bytesPerSampleTotal: number, channels: number, sampleRate: number): Uint8Array {
  const h = new Uint8Array(44);
  const v = new DataView(h.buffer);
  const write = (s: string, at: number) => {
    for (let i = 0; i < s.length; i++) h[at + i] = s.charCodeAt(i);
  };
  write("RIFF", 0);
  v.setUint32(4, 36 + bytesPerSampleTotal, true);
  write("WAVE", 8);
  write("fmt ", 12);
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, channels, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * channels * 2, true);
  v.setUint16(32, channels * 2, true);
  v.setUint16(34, 16, true);
  write("data", 36);
  v.setUint32(40, bytesPerSampleTotal, true);
  return h;
}

const toI16 = (x: number) => (x >= 1 ? 32767 : x <= -1 ? -32768 : (x * 32768) | 0);

/** DeNoise-free center reduction: reduced = L − R, center = (L + R) / 2, each on both channels. */
export async function reduceToWav(
  input: Blob & { name?: string },
  onProgress: (stage: Stage, percent: number) => void,
  options: { arrayBuffer?: ArrayBuffer; decode?: (bytes: ArrayBuffer) => Promise<AudioBuffer> } = {},
): Promise<ReductionResult> {
  const isAudioName = AUDIO_EXT.test(input.name ?? "") || /^audio\//.test(input.type || "") || input.type === "";
  let bytes: ArrayBuffer;
  try {
    bytes = options.arrayBuffer ?? (await input.arrayBuffer());
  } catch {
    throw new ReductionError("decode");
  }
  if (bytes.byteLength < 45) throw new ReductionError(isAudioName ? "empty" : "not-audio");
  onProgress("reading", 4);
  let buf: AudioBuffer;
  try {
    if (options.decode) {
      buf = await options.decode(bytes);
    } else {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctor();
      try {
        buf = await ctx.decodeAudioData(bytes.slice(0));
      } finally {
        void ctx.close();
      }
    }
  } catch {
    throw new ReductionError(isAudioName ? "decode" : "not-audio");
  }
  if (!buf || !buf.length) throw new ReductionError(isAudioName ? "empty" : "not-audio");
  if (buf.sampleRate < 8000) throw new ReductionError("decode");

  const frames = Math.max(buf.length, buf.sampleRate); // an empty decode still writes one second
  const empty = buf.length === 0;
  const sr = buf.sampleRate;
  const L = buf.getChannelData(0);
  const R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
  // A stereo file whose two channels are identical carries no side signal: it is one channel in two slots.
  let diffEnergy = 0;
  let energy = 0;
  if (buf.numberOfChannels > 1) {
    for (let i = 0; i < L.length; i += 7) {
      diffEnergy += (L[i] - R[i]) ** 2;
      energy += (L[i] + R[i]) ** 2;
    }
  }
  const isMono = buf.numberOfChannels < 2 || diffEnergy < energy * 1e-8;
  const perFrame = 4;
  const dataBytes = frames * perFrame;
  const parts: Record<StemName, Uint8Array[]> = { reduced: [wavHeader(dataBytes, 2, sr)], center: [wavHeader(dataBytes, 2, sr)] };
  const peaks: Record<StemName, number[]> = { reduced: new Array(PEAKS).fill(0), center: new Array(PEAKS).fill(0) };
  const bucketSize = Math.max(1, Math.ceil(frames / PEAKS));
  let lastBucket = -1;
  let running: Record<StemName, number> = { reduced: 0, center: 0 };

  for (let start = 0; start < frames; start += CHUNK) {
    const end = Math.min(frames, start + CHUNK);
    const n = end - start;
    const rd = new Uint8Array(n * perFrame);
    const cd = new Uint8Array(n * perFrame);
    for (let i = 0; i < n; i++) {
      const at = start + i;
      const l = empty || at >= buf.length ? 0 : L[at];
      const r = empty || at >= buf.length ? 0 : R[at];
      const diff = l - r;
      const sum = (l + r) * 0.5;
      const ar = toI16(diff);
      const ac = toI16(sum);
      const o = i * perFrame;
      rd[o] = ar & 255;
      rd[o + 1] = (ar >> 8) & 255;
      rd[o + 2] = rd[o];
      rd[o + 3] = rd[o + 1];
      cd[o] = ac & 255;
      cd[o + 1] = (ac >> 8) & 255;
      cd[o + 2] = cd[o];
      cd[o + 3] = cd[o + 1];
      const bucket = Math.min(PEAKS - 1, (at / bucketSize) | 0);
      if (bucket !== lastBucket) {
        if (lastBucket >= 0) {
          peaks.reduced[lastBucket] = running.reduced;
          peaks.center[lastBucket] = running.center;
        }
        running = { reduced: 0, center: 0 };
        lastBucket = bucket;
      }
      const dr = Math.abs(diff);
      if (dr > running.reduced) running.reduced = dr;
      const dc = Math.abs(sum);
      if (dc > running.center) running.center = dc;
    }
    parts.reduced.push(rd);
    parts.center.push(cd);
    const done = end / frames;
    onProgress("reducing", Math.round(done * 100));
    await new Promise<void>((r) => setTimeout(r, 0));
  }
  if (lastBucket >= 0) {
    peaks.reduced[lastBucket] = running.reduced;
    peaks.center[lastBucket] = running.center;
  }
  onProgress("writing", 100);
  const stem = (name: StemName): Stem => {
    const all = parts[name];
    const blob = new Blob(all as BlobPart[], { type: "audio/wav" });
    return { blob, bytes: blob.size, peaks: peaks[name] };
  };
  return {
    sampleRate: sr,
    duration: frames / sr,
    frames,
    channels: 2,
    isMono,
    empty,
    reduced: stem("reduced"),
    center: stem("center"),
  };
}

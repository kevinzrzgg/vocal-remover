// Opens the WAVs Vocal Remover downloaded (checks/verify-live.mjs keeps them under .cache/out/) and measures them:
// header, duration against the song's, peak, that they are not silent, and that the two outputs are different takes.
import fs from "node:fs";
import path from "node:path";

const lines = [], okAll = [];
const m = (name, ok, value, unit, detail) => { lines.push(`MEASURE ${JSON.stringify({ name, ok, value, unit, detail })}`); okAll.push(ok); };
const read = (f) => {
  if (!fs.existsSync(f)) return null;
  const b = fs.readFileSync(f);
  let off = 12, fmt = null, data = null;
  while (off + 8 <= b.length) {
    const id = b.subarray(off, off + 4).toString(), size = b.readUInt32LE(off + 4);
    if (id === "fmt ") fmt = { ch: b.readUInt16LE(off + 10), rate: b.readUInt32LE(off + 12), bits: b.readUInt16LE(off + 22) };
    if (id === "data") { data = { start: off + 8, size }; break; }
    off += 8 + size + (size % 2);
  }
  return { b, wav: b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WAVE", fmt, data };
};
const stats = (w) => {
  const { b, fmt, data } = w, frame = fmt.ch * fmt.bits / 8;
  let peak = 0, sum = 0, n = 0;
  const seconds = data.size / (fmt.rate * frame);
  for (let t = 30; t < Math.min(seconds - 1, 60); t += 1 / fmt.rate) {
    const i = data.start + Math.floor(t * fmt.rate) * frame;
    const l = b.readInt16LE(i), r = b.readInt16LE(i + fmt.bits / 8);
    peak = Math.max(peak, Math.abs(l), Math.abs(r)); sum += l * l + r * r; n += 2;
  }
  return { seconds, peakDb: 20 * Math.log10(peak / 32768), rmsDb: 10 * Math.log10(sum / n / 32768 / 32768) };
};
let truthSeconds = 0;
try { const f = JSON.parse(process.env.SHIPSITE_FIXTURES || "{}"); truthSeconds = Object.values(f.fixtures || {}).map((x) => x.truth?.seconds).find(Boolean) || 0; } catch {}
const out = {};
for (const name of ["reduced", "center"]) {
  const w = read(path.resolve(`.cache/out/${name}.wav`));
  if (!w) { m(`${name} wav present`, name === "reduced", 0, "", "missing"); continue; }
  m(`${name} wav header`, w.wav && w.fmt?.rate === 44100 && w.fmt?.ch === 2 && w.fmt?.bits === 16, w.fmt?.rate ?? 0, "Hz", `${w.fmt?.ch} ch, ${w.fmt?.bits} bit PCM`);
  const s = stats(w);
  out[name] = s;
  m(`${name} duration`, s.seconds > 150 && (!truthSeconds || Math.abs(s.seconds - truthSeconds) < 5), +s.seconds.toFixed(2), "s", truthSeconds ? `the song is ${truthSeconds} s` : "a whole song, 150 s or more");
  // The centre mix is (L+R)/2, which cannot rise above the song's own peak: a song mastered to 0 dBFS gives 0 here. The bound is "never above full scale".
  m(`${name} peak within full scale`, s.peakDb <= 0, +s.peakDb.toFixed(1), "dBFS", "bounds <= 0");
  m(`${name} not silent`, s.rmsDb > -60, +s.rmsDb.toFixed(1), "dBFS RMS", "bounds > -60");
}
if (out.reduced && out.center) m("the two outputs differ", Math.abs(out.reduced.rmsDb - out.center.rmsDb) > 0.5 || Math.abs(out.reduced.peakDb - out.center.peakDb) > 0.5, +(out.reduced.rmsDb - out.center.rmsDb).toFixed(1), "dB", "reduced RMS minus vocals RMS");
console.log(lines.join("\n"));
process.exit(okAll.every(Boolean) ? 0 : 1);

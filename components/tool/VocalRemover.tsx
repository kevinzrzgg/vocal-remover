"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type ChangeEvent, type FormEvent } from "react";
import { SiteEvents } from "@/components/SiteEvents";
import { track } from "@/lib/shipsite-events";
import { reduceToWav, ReductionError, type ReductionResult, type Stage, type StemName } from "@/lib/vocal-dsp";
import { uiStringsFor, formatMessage, type UiStrings } from "@/lib/ui-strings";

type State = "empty" | "working" | "done" | "error";

type Props = { language?: string };

const EXAMPLE_URL = "/audio/goodbye-to-spring.mp3";
const MIN_BYTES = 12000;

function fmtTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function fmtSize(bytes: number): string {
  return bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

function wavePath(peaks: number[], bars = 120): string {
  // One path of mirrored bars: each bucket scaled to the loudest bucket of this stem, so the shape reads
  // (a master at 0 dBFS is still a waveform, not a block).
  const w = 600 / bars;
  const max = Math.max(0.0001, ...peaks);
  return peaks.map((p, i) => {
    const h = Math.max(1.5, Math.sqrt(Math.max(0, p) / max) * 22);
    const x = (i * w).toFixed(1);
    return `M${x} ${(24 - h).toFixed(1)}h${w.toFixed(1)}v${(h * 2).toFixed(1)}h-${w.toFixed(1)}z`;
  }).join("");
}

export default function VocalRemover({ language = "en" }: Props) {
  const ui = useMemo<UiStrings>(() => uiStringsFor(language), [language]);
  const inputRef = useRef<HTMLInputElement>(null);
  const zoneRef = useRef<HTMLLabelElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  // The same file in a ref: a press that follows the pick in the same tick still sees it.
  const fileRef = useRef<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [state, setState] = useState<State>("empty");
  const [stage, setStage] = useState<Stage>("reading");
  const [percent, setPercent] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<"not-audio" | "empty" | "decode" | null>(null);
  const [result, setResult] = useState<ReductionResult | null>(null);
  const [title, setTitle] = useState("");
  const [playing, setPlaying] = useState<"original" | StemName | null>(null);
  const [pos, setPos] = useState(0);
  const [urls, setUrls] = useState<{ original: string; reduced: string; center: string } | null>(null);
  const [origUrl, setOrigUrl] = useState<string | null>(null);
  const [origPeaks, setOrigPeaks] = useState<number[] | null>(null);
  const [seekable, setSeekable] = useState(false);
  const cancelRef = useRef(false);
  const runId = useRef(0);

  const revoke = useCallback(() => {
    setUrls((u) => {
      if (u) Object.values(u).forEach((x) => URL.revokeObjectURL(x));
      return null;
    });
  }, []);

  useEffect(() => () => revoke(), [revoke]);

  const stop = useCallback(() => {
    // Detach the old clip fully, so no late event of its own touches the new one's position or state.
    const old = audioRef.current;
    if (old) {
      old.onended = null; old.ontimeupdate = null; old.onloadedmetadata = null; old.onloadeddata = null;
      old.pause();
      old.removeAttribute("src");
      old.load();
      audioRef.current = null;
    }
    setPlaying(null);
  }, []);

  const run = useCallback(
    async (f: File) => {
      const id = ++runId.current;
      cancelRef.current = false;
      setState("working");
      setStage("reading");
      setPercent(2);
      setElapsed(0);
      setError(null);
      const started = Date.now();
      const tick = window.setInterval(() => setElapsed((Date.now() - started) / 1000), 250);
      try {
        const res = await reduceToWav(f, (s, p) => {
          if (cancelRef.current) throw new ReductionError("decode");
          if (id !== runId.current) return;
          setStage(s);
          setPercent(Math.min(100, p));
        });
        if (cancelRef.current || id !== runId.current) return;
        setResult(res);
        setUrls({ original: URL.createObjectURL(f), reduced: URL.createObjectURL(res.reduced.blob), center: URL.createObjectURL(res.center.blob) });
        setState("done");
        // The kit's watcher can miss a state change; the completion is posted at the moment it happens.
        track("task_complete", { operation: "reduce-vocals" });
      } catch (e) {
        if (id !== runId.current) return;
        if (cancelRef.current) {
          setState("empty");
          return;
        }
        setError(e instanceof ReductionError ? e.code : "decode");
        setState("error");
      } finally {
        window.clearInterval(tick);
      }
    },
    [],
  );
  const load = useCallback((f: File) => {
    stop();
    revoke();
    setSeekable(false);
    setOrigPeaks(null);
    setOrigUrl((u) => {
      if (u) URL.revokeObjectURL(u);
      return URL.createObjectURL(f);
    });
    fileRef.current = f;
    setFile(f);
    // The original's own waveform: read from the file, so the first line shows the song as given.
    void (async () => {
      try {
        const buf = await f.arrayBuffer();
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new Ctx();
        const audio = await ctx.decodeAudioData(buf);
        const ch = audio.getChannelData(0);
        const bucket = Math.floor(ch.length / 120);
        const peaks: number[] = [];
        for (let i = 0; i < 120; i++) {
          let m = 0;
          const s = i * bucket;
          for (let j = s; j < s + bucket; j += 16) m = Math.max(m, Math.abs(ch[j]));
          peaks.push(m);
        }
        void ctx.close();
        setOrigPeaks(peaks);
      } catch {
        setOrigPeaks(null);
      }
    })();
    setResult(null);
    setError(null);
    setState("empty");
    setTitle(f.name);
    void run(f);
  }, [revoke, stop]);

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) load(f);
    e.target.value = "";
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) {
      load(f);
    }
  };


  const cancel = () => {
    cancelRef.current = true;
    runId.current++;
    setState("empty");
  };

  const hearExample = async () => {
    try {
      setTitle(ui.exampleLoading);
      setState("working");
      setStage("reading");
      setPercent(2);
      const r = await fetch(EXAMPLE_URL);
      const b = await r.blob();
      const f = new File([b], `${ui.exampleTitle}.mp3`, { type: "audio/mpeg" });
      fileRef.current = f;
      setFile(f);
      setTitle(f.name);
      await run(f);
    } catch {
      setError("decode");
      setState("error");
    }
  };

  const start = () => {
    if (state === "working") return;
    if (state === "done" || state === "error") {
      // Done with this song: stop playback, clear the result and ask for the next one.
      stop();
      cancelRef.current = true;
      runId.current++;
      fileRef.current = null;
      setFile(null);
      setResult(null);
      setError(null);
      setOrigPeaks(null);
      setState("empty");
      inputRef.current?.click();
      return;
    }
    const f = fileRef.current;
    if (!f) {
      inputRef.current?.click();
      return;
    }
    void run(f);
  };

  const togglePlay = (which: "original" | StemName) => {
    const src = which === "original" ? urls?.original ?? origUrl ?? undefined : urls?.[which as StemName];
    if (!src) return;
    if (playing === which && audioRef.current) {
      audioRef.current.pause();
      setPlaying(null);
      return;
    }
    stop();
    const a = new Audio(src);
    audioRef.current = a;
    a.onloadedmetadata = () => setSeekable(true);
    // A play started before a large clip is loaded can be interrupted by the load itself; start it again once.
    a.onloadeddata = () => {
      if (audioRef.current === a && a.paused) void a.play().catch(() => {});
    };
    a.ontimeupdate = () => setPos(a.currentTime / (a.duration || 1));
    a.onended = () => {
      setPlaying(null);
      setPos(0);
    };
    setPlaying(which);
    setPos(0);
    // One play call from the click itself: a second call on load interrupts the first in WebKit.
    a.play().catch(() => { if (audioRef.current === a) setPlaying(null); });
  };

  const seek = (e: ChangeEvent<HTMLInputElement> | FormEvent<HTMLInputElement>) => {
    const a = audioRef.current;
    const v = Number((e.target as HTMLInputElement).value);
    setPos(v);
    if (!a || !a.duration) return;
    a.currentTime = v * a.duration;
  };

  const downloadName = (stem: StemName) => `${(title || "song").replace(/\.[^.]+$/, "")}-${stem}.wav`;
  const duration = result ? result.duration : 0;
  const ready = !!file && state !== "working";
  // The one action that finishes the job. While a song is running it is disabled, so the
  // measurement kit records task_start from the click, not from the later file dialog.

  const stems: { key: "original" | StemName; name: string; hint: string; url: string | undefined; peaks?: number[] }[] = result
    ? [
        { key: "original", name: ui.stemOriginal, hint: ui.stemOriginalHint, url: urls?.original, peaks: origPeaks ?? undefined },
        // A one-channel file has no side signal, so this stem is silence: it is still offered, and its hint says so.
        { key: "reduced", name: ui.stemReduced, hint: result.isMono ? ui.stemReducedMonoHint : ui.stemReducedHint, url: urls?.reduced, peaks: result.reduced.peaks },
        { key: "center", name: ui.stemCenter, hint: ui.stemCenterHint, url: urls?.center, peaks: result.center.peaks },
      ]
    : [];

  return (
    <div className="tool ss-tool" id="tool" data-tool data-capability="center-reduction" data-state={state} data-operation="reduce-vocals">
      <SiteEvents />
      <div className="drop">
        <label
          ref={zoneRef}
          className={`zone${dragging ? " zone--over" : ""}${file ? " zone--has" : ""}`}
          htmlFor="song"
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M24 32V10m-9 9 9-9 9 9" />
            <path d="M8 32v6a2 2 0 0 0 2 2h28a2 2 0 0 0 2-2v-6" />
          </svg>
          <span className="zone__text">
            <b>{file ? file.name : ui.toolZoneTitle}</b>
            <small>{file ? ui.toolReplaceFile : ui.toolZoneHint}</small>
          </span>
          <span className="btn btn-secondary zone__btn" aria-hidden="true">{ui.toolChoose}</span>
          <input id="song" data-tool-input="song" ref={inputRef} type="file" accept="audio/mpeg,audio/wav,audio/x-m4a,audio/mp4,audio/ogg,audio/flac,audio/aac" hidden onChange={onPick} />
        </label>
        <div className="side">
          <button
            type="button"
            className="btn btn-primary btn--solid"
            data-tool-primary
            aria-disabled={!ready}
            aria-busy={state === "working"}
            onClick={start}
          >
            {state === "working" ? ui.toolStageWriting : !file ? ui.toolPrimaryNotReady : state === "done" ? ui.toolPrimaryAgain : ui.toolPrimaryRun}
          </button>
          <button type="button" className="qlink" data-shipsite-example onClick={hearExample}>
            {ui.exampleLink}
          </button>
          <a className="credit" href={ui.exampleCreditHref} target="_blank" rel="noopener noreferrer" data-shipsite-example-credit>
            {ui.exampleBy}
          </a>
        </div>
      </div>
      <p className="fine">
        {state === "error" ? (
          <span className="err" role="alert">
            {error === "not-audio" ? ui.toolErrorNotAudio : error === "empty" ? ui.toolErrorEmpty : ui.toolErrorDecode}{" "}
            <button type="button" className="qlink qlink--err" onClick={() => inputRef.current?.click()}>
              {ui.toolChooseAnother}
            </button>
          </span>
        ) : file && state !== "done" ? (
          `${fmtSize(file.size)}`
        ) : (
          ui.toolRunsHint
        )}
      </p>

      {state === "working" && (
        <div className="progress">
          <div>
            <p className="stage" aria-live="polite">
              {stage === "reading" ? ui.toolStageReading : stage === "reducing" ? ui.toolStageReducing : ui.toolStageWriting}
            </p>
            <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={ui.toolWholeJob}>
              <i style={{ width: `${percent}%` }} />
            </div>
          </div>
          <span className="elapsed">{fmtTime(elapsed)}</span>
          <button type="button" className="btn btn-cancel" onClick={cancel}>
            {ui.toolCancel}
          </button>
        </div>
      )}

      <div className="tool-output" data-tool-output data-state={state}>
        {result && (
          <>
            <div className="summary">
              <span>
                <b>{title}</b>
              </span>
              <span>{fmtSize(file?.size ?? 0)}</span>
              <span>{fmtTime(duration)}</span>
              <span>{result.isMono ? ui.toolOneChannel : ui.toolTwoChannels}</span>
            </div>
            {result.isMono && <p className="fine warn">{ui.toolMonoWarning}</p>}
            <div className="results">
              <div className="stems">
                {stems.map((s) => (
                  <div className="stem" data-stem={s.key} key={s.key}>
                    <button
                      type="button"
                      className="play"
                      data-play
                      aria-label={`${playing === s.key ? ui.pause : ui.play} ${s.name.toLowerCase()}`}
                      onClick={() => togglePlay(s.key)}
                    >
                      {playing === s.key ? ui.pause : ui.play}
                    </button>
                    <span>
                      <b>{s.name}</b>
                      <small>{s.key === "original" ? fmtTime(duration) : `WAV, ${fmtTime(duration)}`}</small>
                    </span>
                    <svg className="wave" viewBox="0 0 600 48" preserveAspectRatio="none" aria-hidden="true">
                      {s.peaks ? <path d={wavePath(s.peaks)} className="wave__fill" /> : null}
                      <rect x={pos * 600 - 1} y="0" width="2" height="48" className="wave__at" />
                    </svg>
                    {s.key === "original" ? (
                      <span className="btn btn-secondary btn-dl btn-dl--off">{ui.toolNoDownload}</span>
                    ) : (
                      <a
                        className="btn btn-secondary btn-dl"
                        data-download
                        data-shipsite-export="wav"
                        href={s.url}
                        download={downloadName(s.key as StemName)}
                        onClick={() => track("export", { format: "wav" })}
                      >
                        {ui.download}
                      </a>
                    )}
                  </div>
                ))}
              </div>
              <input className="seek" type="range" min={0} max={1} step={0.001} value={pos} aria-label={ui.seek} onInput={seek} onChange={seek} disabled={!seekable} />
              <p className="fine">{ui.toolDoneNote}</p>
            </div>
          </>
        )}
        {state === "error" && (
          <p className="fine err" role="alert">
            {ui.toolChooseAnother}
          </p>
        )}
      </div>
    </div>
  );
}

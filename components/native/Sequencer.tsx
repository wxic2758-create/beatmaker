"use client";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { voices, mixBar, wav } from "@/lib/drum-audio";
import type { UiStrings } from "@/lib/ui-strings";

const key = "beatmaker:one-bar:1";
const blank = () => voices.map(() => Array<boolean>(16).fill(false));
const example = () =>
  [
    [1, 9],
    [5, 13],
    [1, 3, 5, 7, 9, 11, 13, 15],
  ].map((steps) => Array.from({ length: 16 }, (_, i) => steps.includes(i + 1)));
const valid = (t: string) => +t >= 40 && +t <= 240;
const audible = (grid: boolean[][]) => grid.some((row) => row.some(Boolean));
type Loop = {
  node: AudioBufferSourceNode;
  start: number;
  duration: number;
  gain: GainNode;
};
function phase(loop: Loop, now: number) {
  return (Math.max(0, now - loop.start) % loop.duration) / loop.duration;
}
function fade(loop: Loop, time: number) {
  loop.gain.gain.cancelScheduledValues(time);
  loop.gain.gain.setValueAtTime(loop.gain.gain.value, time);
  loop.gain.gain.linearRampToValueAtTime(0, time + 0.006);
  loop.node.stop(time + 0.007);
}
export function Sequencer({ s, title }: { s: UiStrings; title: string }) {
  const [grid, setGrid] = useState(blank),
    [tempo, setTempo] = useState("120"),
    [beat, setBeat] = useState(0),
    [cursor, setCursor] = useState(0),
    [head, setHead] = useState(-1);
  const [playing, play] = useState(false),
    [busy, load] = useState(false),
    [progress, report] = useState(0),
    [msg, note] = useState(""),
    [warning, warn] = useState(""),
    [url, setUrl] = useState("");
  const [undo, remember] = useState<boolean[][] | null>(null);
  const context = useRef<AudioContext | null>(null),
    sounds = useRef<AudioBuffer[]>([]),
    loop = useRef<Loop | null>(null),
    revision = useRef(0),
    position = useRef(0);
  const pads = useRef<(HTMLButtonElement | null)[]>([]),
    input = useRef<HTMLInputElement>(null);
  // Multiple pad presses can arrive before React commits a new frame.
  const pattern = useRef(grid);
  const ready = valid(tempo) && audible(grid);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved) {
        const d = JSON.parse(saved);
        if (
          typeof d.tempo === "string" &&
          valid(d.tempo) &&
          Array.isArray(d.grid) &&
          d.grid.length === 3 &&
          d.grid.every(
            (r: unknown) =>
              Array.isArray(r) &&
              r.length === 16 &&
              r.every((v) => typeof v === "boolean"),
          )
        ) {
          pattern.current = d.grid;
          setGrid(d.grid);
          setTempo(d.tempo);
          note(s.draft);
        } else localStorage.removeItem(key);
      }
    } catch {
      warn(s.noDraft);
    }
    return () => {
      revision.current++;
      void context.current?.close();
    };
  }, [s.draft, s.noDraft]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  useEffect(() => {
    if (!playing) {
      setHead(-1);
      return;
    }
    let id = 0;
    function tick() {
      if (loop.current && context.current)
        setHead(
          Math.floor(16 * phase(loop.current, context.current.currentTime)),
        );
      id = requestAnimationFrame(tick);
    }
    tick();
    return () => cancelAnimationFrame(id);
  }, [playing]);
  function stop(pause = false) {
    revision.current++;
    const a = context.current,
      l = loop.current;
    position.current = pause && l && a ? phase(l, a.currentTime) : 0;
    if (l && a) fade(l, a.currentTime);
    loop.current = null;
    play(false);
    load(false);
  }
  function render(next: boolean[][], bpm: string) {
    const a = context.current!,
      old = loop.current;
    const buffer = mixBar(a, sounds.current, next, +bpm);
    const download = URL.createObjectURL(
      new Blob([wav(buffer.getChannelData(0), buffer.sampleRate)], {
        type: "audio/wav",
      }),
    );
    const node = a.createBufferSource(),
      gain = a.createGain();
    node.loop = true;
    node.buffer = buffer;
    node.connect(gain).connect(a.destination);
    const at = a.currentTime + 0.004,
      offset = (old ? phase(old, at) : position.current) * buffer.duration;
    if (old) {
      fade(old, at);
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(1, at + 0.006);
    }
    node.start(at, offset);
    loop.current = {
      node,
      gain,
      start: at - offset,
      duration: buffer.duration,
    };
    play(true);
    setUrl(download);
  }
  function edit(next: boolean[][], bpm = tempo) {
    pattern.current = next;
    setGrid(next);
    setTempo(bpm);
    note("");
    try {
      if (!audible(next)) localStorage.removeItem(key);
      else if (valid(bpm))
        localStorage.setItem(key, JSON.stringify({ tempo: bpm, grid: next }));
    } catch {
      warn(s.noDraft);
    }
    if (loop.current && valid(bpm) && audible(next)) {
      try {
        render(next, bpm);
        return;
      } catch {
        note(s.error);
      }
    }
    stop();
    setUrl("");
  }
  async function start() {
    if (playing) {
      stop(true);
      return;
    }
    if (busy) return;
    if (!ready) {
      if (!valid(tempo)) input.current?.focus();
      else {
        pads.current[cursor]?.focus();
        note(s.hint);
      }
      return;
    }
    const id = ++revision.current;
    load(true);
    report(0);
    note("");
    let timer: number | undefined;
    try {
      const a = (context.current ??= new AudioContext());
      const controller = new AbortController();
      const timeout = new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => {
          controller.abort();
          reject(Error());
        }, 15000);
      });
      const kit = sounds.current.length
        ? sounds.current
        : Promise.all(
            voices.map(async (v) => {
              const response = await fetch("/drums/" + v + ".mp3", {
                signal: controller.signal,
              });
              if (!response.ok) throw Error();
              const sample = await a.decodeAudioData(
                await response.arrayBuffer(),
              );
              if (id === revision.current) report((n) => n + 1);
              return sample;
            }),
          );
      const [, buffers] = await Promise.race([
        Promise.all([a.resume(), kit]),
        timeout,
      ]);
      if (id !== revision.current) return;
      sounds.current = buffers;
      await new Promise((resolve) => window.setTimeout(resolve, 24));
      if (id === revision.current) render(grid, tempo);
    } catch {
      if (id === revision.current) {
        note(s.error);
        setUrl("");
      }
    } finally {
      clearTimeout(timer);
      if (id === revision.current) load(false);
    }
  }
  function move(n: number) {
    // Reveal the target beat before focus, even when the next key arrives
    // before the next paint or the pad was hidden on a narrow screen.
    flushSync(() => {
      setBeat(Math.floor((n % 16) / 4));
      setCursor(n);
    });
    pads.current[n]?.focus();
  }
  return (
    <section
      id="tool"
      data-tool-id="bar-mix"
      data-capability="bar-mix"
      data-operation="mix"
      data-state={
        busy ? "working" : msg === s.error ? "error" : url ? "result" : "idle"
      }
      data-error={msg === s.error ? "audio" : undefined}
    >
      <div className="seq-head">
        <h2>{title}</h2>
        <label>
          {s.tempo}
          <input
            ref={input}
            data-tool-input="bpm"
            type="number"
            inputMode="decimal"
            min="40"
            max="240"
            step="any"
            value={tempo}
            aria-invalid={!valid(tempo)}
            onChange={(e) => edit(pattern.current, e.target.value)}
          />
        </label>
      </div>
      <p>{!valid(tempo) ? s.tempoError : s.hint}</p>
      <div className="beat-tabs">
        {[0, 1, 2, 3].map((b) => (
          <button
            key={b}
            aria-pressed={beat === b}
            data-live={Math.floor(head / 4) === b}
            onClick={() => {
              setBeat(b);
              setCursor(16 * Math.floor(cursor / 16) + 4 * b);
            }}
          >
            {s.beat} {b + 1}
          </button>
        ))}
      </div>
      <div role="group" aria-label={s.gridName} aria-description={s.next}>
        {voices.map((v, j) => (
          <div data-row={v} className="voice" key={v}>
            <b>{s[v]}</b>
            {[0, 1, 2, 3].map((b) => (
              <div key={b} className="beat" data-editing={beat === b}>
                {[0, 1, 2, 3].map((k) => {
                  const i = 4 * b + k,
                    n = j * 16 + i;
                  return (
                    <button
                      className="pad"
                      key={i}
                      ref={(el) => {
                        pads.current[n] = el;
                      }}
                      data-step={i + 1}
                      data-live={head === i}
                      aria-label={`${s[v]} ${s.step} ${i + 1}`}
                      aria-pressed={grid[j][i]}
                      tabIndex={cursor === n ? 0 : -1}
                      onKeyDown={(e) => {
                        const to: Record<string, number> = {
                          ArrowLeft: n - (i ? 1 : 0),
                          ArrowRight: n + (i === 15 ? 0 : 1),
                          ArrowUp: n - (j ? 16 : 0),
                          ArrowDown: n + (j === 2 ? 0 : 16),
                          Home: n - i,
                          End: n - i + 15,
                        };
                        if (Object.hasOwn(to, e.key)) {
                          e.preventDefault();
                          move(to[e.key]);
                        }
                      }}
                      onClick={() => {
                        setCursor(n);
                        setBeat(b);
                        remember(pattern.current);
                        edit(
                          pattern.current.map((row, r) =>
                            r === j
                              ? row.map((on, h) => (h === i ? !on : on))
                              : row,
                          ),
                        );
                      }}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="transport">
        <button
          className="primary"
          data-tool-primary
          data-jtbd-action
          aria-disabled={!ready || busy}
          aria-busy={busy}
          data-playing={playing}
          onClick={start}
        >
          {busy
            ? s.loading
            : playing
              ? s.pause
              : ready
                ? s.play
                : valid(tempo)
                  ? s.empty
                  : s.tempoError}
        </button>
        {url && (
          <a
            data-tool-output
            data-tool-download="wav"
            download={`beatmaker-${tempo}.wav`}
            href={url}
            onClick={() => note(s.save)}
          >
            {s.exportWav}
          </a>
        )}
      </div>
      {busy && <progress max={3} value={progress} aria-label={s.loading} />}
      {msg && msg !== s.hint && <p role="status">{msg}</p>}
      <div className="helpers">
        {audible(grid) ? (
          <button
            onClick={() => {
              remember(grid);
              edit(blank());
            }}
          >
            {s.clear}
          </button>
        ) : (
          <button
            data-shipsite-example
            onClick={() => {
              remember(grid);
              edit(example());
            }}
          >
            {s.example}
          </button>
        )}
        {undo && (
          <button
            onClick={() => {
              edit(undo);
              remember(null);
            }}
          >
            {s.undo}
          </button>
        )}
      </div>
      {warning && <p role="status">{warning}</p>}
    </section>
  );
}

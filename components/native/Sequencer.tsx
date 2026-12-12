"use client";
import { useEffect, useRef, useState } from "react";
import { voices, mixBar, wav } from "@/lib/drum-audio";
import type { UiStrings } from "@/lib/ui-strings";
export function Sequencer({ s, title }: { s: UiStrings; title: string }) {
  const [grid, G] = useState(() =>
      voices.map(() => Array<boolean>(16).fill(false)),
    ),
    [tempo, T] = useState("120"),
    [beat, B] = useState(0),
    [playing, P] = useState(false),
    [busy, Z] = useState(false),
    [msg, M] = useState(""),
    [url, U] = useState("");
  const ctx = useRef<AudioContext | null>(null),
    samples = useRef<AudioBuffer[]>([]),
    src = useRef<AudioBufferSourceNode | null>(null),
    rev = useRef(0);
  const valid = +tempo >= 40 && +tempo <= 240,
    ready = valid && grid.some((row) => row.some(Boolean));
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  useEffect(
    () => () => {
      rev.current++;
      void ctx.current?.close();
    },
    [],
  );
  function reset() {
    rev.current++;
    src.current?.stop();
    src.current = null;
    P(false);
    Z(false);
    M("");
    U("");
  }
  async function start() {
    if (playing) {
      src.current?.stop();
      src.current = null;
      P(false);
      return;
    }
    if (busy) return;
    if (!ready) {
      M(valid ? s.hint : s.tempoError);
      return;
    }
    const id = ++rev.current;
    Z(true);
    M("");
    try {
      const a = (ctx.current ??= new AudioContext());
      await a.resume();
      if (!samples.current.length)
        samples.current = await Promise.all(
          voices.map(async (v) => {
            const r = await fetch("/drums/" + v + ".mp3");
            if (!r.ok) throw Error();
            return a.decodeAudioData(await r.arrayBuffer());
          }),
        );
      if (id !== rev.current) return;
      const buffer = mixBar(a, samples.current, grid, +tempo),
        node = a.createBufferSource();
      node.buffer = buffer;
      node.loop = true;
      node.connect(a.destination);
      node.start();
      src.current = node;
      P(true);
      U(
        URL.createObjectURL(
          new Blob([wav(buffer.getChannelData(0), buffer.sampleRate)], {
            type: "audio/wav",
          }),
        ),
      );
    } catch {
      if (id === rev.current) M(s.error);
    } finally {
      if (id === rev.current) Z(false);
    }
  }
  return (
    <section
      id="tool"
      data-tool-id="bar-mix"
      data-capability="bar-mix"
      data-operation="mix"
      data-state={
        busy ? "working" : url ? "result" : msg === s.error ? "error" : "idle"
      }
      data-error={msg === s.error ? "audio" : undefined}
    >
      <div className="seq-head">
        <h2>{title}</h2>
        <label>
          {s.tempo}{" "}
          <input
            data-tool-input="bpm"
            type="number"
            min="40"
            max="240"
            value={tempo}
            onChange={(e) => {
              reset();
              T(e.target.value);
            }}
          />
        </label>
      </div>
      <p>{s.hint}</p>
      <div className="beat-tabs">
        {[0, 1, 2, 3].map((b) => (
          <button key={b} aria-pressed={beat === b} onClick={() => B(b)}>
            {s.beat} {b + 1}
          </button>
        ))}
      </div>
      {voices.map((v, j) => (
        <div data-row={v} className="voice" key={v}>
          <b>{s[v]}</b>
          {[0, 1, 2, 3].map((b) => (
            <div key={b} className="beat" data-editing={beat === b}>
              {[0, 1, 2, 3].map((k) => {
                const i = b * 4 + k;
                return (
                  <button
                    className="pad"
                    key={i}
                    data-step={i + 1}
                    aria-label={`${s[v]} ${s.step} ${i + 1}`}
                    aria-pressed={grid[j][i]}
                    onClick={() => {
                      reset();
                      G((current) =>
                        current.map((r, n) =>
                          n === j ? r.map((on, h) => (h === i ? !on : on)) : r,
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
      <div className="transport">
        <button
          className="primary"
          data-tool-primary
          aria-disabled={!ready || busy}
          aria-busy={busy}
          onClick={start}
        >
          {busy
            ? s.loading
            : playing
              ? s.pause
              : ready
                ? s.play
                : valid
                  ? s.empty
                  : s.tempoError}
        </button>
        {url && (
          <a data-tool-output download={`beatmaker-${tempo}.wav`} href={url}>
            {s.exportWav}
          </a>
        )}
      </div>
      {msg && <p role="status">{msg}</p>}
    </section>
  );
}

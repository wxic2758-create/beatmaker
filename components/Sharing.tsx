'use client'
import { useState, useRef } from 'react'
import {
  Copy,
  Link2,
  Share2,
  ImageDown,
  FileAudio,
  Layers3,
  Piano,
  ArrowDownToLine,
  Check,
  LoaderCircle,
  Play,
  Pause,
} from 'lucide-react'
import { pack, styles, cover, colors, audible, type Beat } from '@/lib/beat'
import { pathFor, type Copy as Strings } from '@/lib/locales'
import type { Engine } from '@/lib/drum-audio'
import { track } from '@/lib/metrics'
type PreviewProps = { b: Beat; step: number }
export function BeatPreview({ b, step }: PreviewProps) {
  return (
    <div className="beat-preview">
      <div className="mini-art">
        <img src={cover(b.cover)} alt="" />
        <div>
          <strong dir="auto">{b.name}</strong>
          <span dir="ltr">
            {styles[b.style][1]} · {b.bpm} BPM {b.generation > 0 ? ' · #' + b.generation : ''}
          </span>
        </div>
      </div>
      <svg aria-hidden="true" viewBox="0 0 350 57" className="mini-grid">
        {b.grid.map((row, r) => (
          <g key={r} opacity={audible(b, r) ? 1 : 0.28}>
            {Array.from(row, (v, i) => (
              <rect
                key={i}
                x={22 * i}
                y={10 * r}
                width="20"
                height="7"
                rx="2"
                fill={v === '0' ? '#333343' : colors[r]}
                opacity={v === '2' ? 0.5 : 1}
              />
            ))}
          </g>
        ))}
        {step >= 0 && <rect x={step * 22} width="20" height="57" rx="2" fill="white" opacity=".4" />}
      </svg>
    </div>
  )
}
export function Share({
  b,
  t,
  play,
  playing,
  step,
  note,
  setNote,
}: PreviewProps & {
  t: Strings
  play: () => void
  playing: boolean
  note: string
  setNote: (value: string) => void
}) {
  const [state, status] = useState<'copied' | 'failed' | 'busy' | 'cardError' | null>(null)
  const field = useRef<HTMLInputElement>(null)
  const suggestions = [
    [t.noteForYou, t.forYouText],
    [t.noteThanks, t.thanksText],
    [t.noteChallenge, b.generation ? t.replyText : t.challengeText],
  ]
  function changeNote(value: string) {
    setNote(value)
    status(null)
  }
  // The public page describes the genre. The chosen artwork and message stay in the fragment.
  const url = location.origin + pathFor('beats/' + styles[b.style][0]) + pack({ beat: b, note: note.trim() })
  async function share(mode: 'copy' | 'native' | 'poster') {
    status(null)
    try {
      if (mode === 'native') {
        await navigator.share({ title: b.name, text: (note.trim() || t.gift) + ' 🎧 ' + b.name, url })
      } else if (mode === 'copy') {
        try {
          await navigator.clipboard.writeText(url)
        } catch {
          field.current!.focus()
          field.current!.select()
          if (!document.execCommand('copy')) throw Error()
        }
        status('copied')
      } else {
        status('busy')
        const saved = await (await import('@/lib/download')).card(b, note.trim(), url, t)
        if (!saved) {
          status('cardError')
          return
        }
        status(null)
      }
      track(mode === 'poster' ? 'card' : mode === 'copy' ? 'copy' : 'share')
    } catch (e) {
      if ((e as Error).name !== 'AbortError') status('failed')
    }
  }
  return (
    <div className="stack">
      <div className="preview-play">
        <BeatPreview b={b} step={step} />
        <button onClick={play} aria-label={playing ? t.stop : t.play}>
          {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
        </button>
      </div>
      <label>
        {t.note}
        <textarea
          className="share-note"
          rows={3}
          disabled={state === 'busy'}
          dir="auto"
          maxLength={120}
          value={note}
          placeholder={t.placeholder}
          onChange={(e) => changeNote(e.target.value)}
        />
      </label>
      <div className="notes">
        {suggestions.map(([label, text]) => (
          <button
            key={label}
            disabled={state === 'busy'}
            aria-pressed={note === text}
            onClick={() => changeNote(note === text ? '' : text)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="link-field">
        <Link2 size={16} />
        <input
          dir="ltr"
          ref={field}
          aria-label={t.link}
          readOnly
          value={url}
          onClick={(e) => e.currentTarget.select()}
        />
      </div>
      <p>{t.shareInfo}</p>
      <div className="actions">
        <button className="btn primary" disabled={state === 'busy'} onClick={() => share('copy')}>
          {state === 'copied' ? <Check /> : <Copy />}
          {state === 'copied' ? t.copied : t.copy}
        </button>
        <button className="btn" disabled={state === 'busy'} onClick={() => share('poster')}>
          {state === 'busy' ? <LoaderCircle className="spin" /> : <ImageDown />}
          {t.poster}
        </button>
        {typeof navigator.share === 'function' && (
          <button className="btn" disabled={state === 'busy'} onClick={() => share('native')}>
            <Share2 />
            {t.share}
          </button>
        )}
      </div>
      {(state === 'failed' || state === 'cardError') && <p role="alert">{t[state]}</p>}
    </div>
  )
}
export function Export({ b, t, engine }: { b: Beat; t: Strings; engine: () => Engine }) {
  const [busy, set] = useState(''),
    [done, ok] = useState('')
  const formats = ['mix', 'stems', 'pattern'] as const
  async function download(k: (typeof formats)[number]) {
    set(k)
    ok('')
    try {
      const ctx = engine()
      await (await import('@/lib/download')).exportFile(k, b, ctx)
      ok(k)
      track(k)
    } catch {
      ok('failed')
    } finally {
      set('')
    }
  }
  return (
    <div className="stack">
      <p dir="auto">
        {b.name} · {b.bpm} BPM ·{' '}
        {new Intl.NumberFormat('en', { style: 'unit', unit: 'second', maximumFractionDigits: 2 }).format(
          240 / b.bpm,
        )}
      </p>
      {formats.map((k, i) => (
        <button className="export-row" key={k} disabled={!!busy} onClick={() => download(k)}>
          {[<FileAudio key={0} />, <Layers3 key={1} />, <Piano key={2} />][i]}
          <span>
            {t[k]}
            <small dir="ltr">{['WAV · 16-bit PCM', 'ZIP · 6 × WAV', 'MIDI · GM'][i]}</small>
          </span>
          {busy === k ? <LoaderCircle className="spin" /> : done === k ? <Check /> : <ArrowDownToLine />}
        </button>
      ))}
      {done === 'failed' && <p role="alert">{t.failed}</p>}
      <p>{t.fileTip}</p>
    </div>
  )
}

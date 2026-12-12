'use client'
import { useState, useRef, useEffect } from 'react'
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
import { pack, styles, cover, colors, audible, bars, type Beat } from '@/lib/beat'
import { pathFor, type Copy as Strings } from '@/lib/locales'
import type { Engine } from '@/lib/drum-audio'
import { track } from '@/lib/metrics'
import { missing } from '@/lib/local-sounds'
import { catalog } from '@/lib/plans.mjs'
import {
  access,
  paidUse,
  usage,
  deliver,
  useAccess,
  cachedPack,
  stagePack,
  confirmPack,
  forgetPack,
  type Identity,
  type Quota,
} from '@/lib/access'
import { Offer } from './Plans'
type PreviewProps = { b: Beat; step: number }
export function BeatPreview({ b, step }: PreviewProps) {
  if (b.sequence?.song) b = { ...b, grid: bars(b)[Math.max(0, Math.floor(step / 16))] ?? b.grid }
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
        {step >= 0 && <rect x={(step % 16) * 22} width="20" height="57" rx="2" fill="white" opacity=".4" />}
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
      {b.voices?.some(Boolean) && (
        <p className="private-info">
          Private samples stay here. This link, QR card and preview use built-in sounds. Export WAV to include
          your audio.
        </p>
      )}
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
export function Export({
  b,
  t,
  engine,
  identity,
  library,
}: {
  b: Beat
  t: Strings
  engine: () => Engine
  identity: Identity
  library: () => void
}) {
  const [busy, set] = useState(''),
    [done, ok] = useState('')
  const [plan, setPlan] = useAccess()
  const [quota, setQuota] = useState<Quota | null>()
  const [hasPack, mark] = useState(false)
  const active = useRef(false)
  useEffect(() => {
    active.current = true
    const refresh = () =>
      usage(identity, plan.enforce)
        .then(setQuota)
        .catch(() => setQuota(null))
    void refresh()
    void cachedPack(identity.revision)
      .then((v) => mark(!!v?.ready))
      .catch(() => {})
    const timer = setInterval(refresh, 5000)
    const bus = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('bm.usage') : null
    if (bus) bus.onmessage = refresh
    return () => {
      active.current = false
      bus?.close()
      clearInterval(timer)
    }
  }, [identity, plan.enforce])
  const formats = ['mix', 'stems', 'pattern'] as const
  async function download(k: (typeof formats)[number]) {
    set(k)
    ok('')
    try {
      const send = await (await import('@/lib/download')).prepareFile(k, b, engine())
      const current = await access()
      if (!active.current) return
      if (current.unavailable && plan.enforce) current.enforce = true
      setPlan(current)
      const result = await deliver(identity, current, () => {
        if (!active.current) throw Error('cancelled')
        send()
      })
      if (result) setQuota(result)
      if (result?.blocked) return
      ok(k)
      track(k)
      if (!identity.demo) {
        if (current.studio) paidUse()
        else track('free_complete')
      }
    } catch (err) {
      ok(err instanceof Error && err.message === missing ? 'missing' : 'failed')
    } finally {
      set('')
    }
  }
  async function bundle() {
    set('pack')
    ok('')
    let pending = false
    try {
      const rev = identity.revision
      const { save, base } = await import('@/lib/download')
      let pack = await cachedPack(rev)
      if (!pack?.ready) {
        const before = await access()
        setPlan(before)
        if (!before.studio || identity.demo) return
        if (!pack && !before.remaining) {
          ok('pack-limit')
          return
        }
        if (!pack?.file) {
          const blob = await (await import('@/lib/project-pack')).createPack(b, engine())
          if (!active.current) return
          pack = await stagePack(rev, await blob.arrayBuffer())
        }
        pending = true
        if (!active.current) return
        const grant = await access('reserve', pack.job)
        if (!grant.studio) {
          ok('unavailable')
          return
        }
        try {
          if (!active.current) throw Error('cancelled')
          save(new Blob([pack.file], { type: 'application/zip' }), base(b) + '-project.zip')
        } catch (e) {
          await access('release', pack.job)
          throw e
        }
        const finish = await access('pack', pack.job)
        if (!finish.studio) {
          ok('unavailable')
          return
        }
        setPlan(finish)
        pack = await confirmPack(rev, pack, base(b) + '-project.zip')
        pending = false
        mark(true)
        paidUse()
      } else if (active.current)
        save(new Blob([pack.file], { type: 'application/zip' }), base(b) + '-project.zip')
      ok('pack')
    } catch (e) {
      ok(
        e instanceof Error && e.message === 'pack-limit'
          ? 'pack-limit'
          : e instanceof Error && e.message === missing
            ? 'missing'
            : 'failed',
      )
    } finally {
      // Failed jobs keep their opaque retry ID but leave no orphaned private audio.
      if (pending) await forgetPack(identity.revision, true).catch(() => {})
      set('')
    }
  }
  const out =
    !plan.loading && plan.meter && !plan.studio && !identity.demo && quota?.remaining === 0 && !quota.repeat
  return (
    <div className="stack">
      <p dir="auto">
        {b.name} · {b.bpm} BPM ·{' '}
        {new Intl.NumberFormat('en', { style: 'unit', unit: 'second', maximumFractionDigits: 2 }).format(
          (bars(b).length * 240) / b.bpm,
        )}
      </p>
      {b.sequence && <p>{b.sequence.song ? 'Song · ' + bars(b).length + ' bars' : 'Current pattern only'}</p>}
      {b.voices?.some(Boolean) && (
        <p className="private-info">
          WAV and stems include your samples. MIDI includes notes and timing only.
        </p>
      )}
      <div className="usage-box" aria-live="polite">
        {plan.loading ? (
          'Checking export allowance…'
        ) : plan.studio ? (
          <>
            Studio · No daily export limit
            <small>
              {plan.remaining} of {catalog.monthlyPacks} packs left · resets{' '}
              {new Date(plan.reset!).toLocaleString('en-US')}
            </small>
          </>
        ) : identity.demo ? (
          'Demo · Exporting this example uses no allowance.'
        ) : !plan.meter ? (
          'Standard exports are free.'
        ) : quota ? (
          <>
            {quota.remaining} of {catalog.dayProjects} free projects left today
            <small>
              This browser · resets at {catalog.freeReset}.{' '}
              {quota.repeat ? 'This project is covered.' : 'All formats and edits count together.'}
            </small>
            {!plan.enforce && (
              <small>Checkout is not open. You can keep exporting past the limit for now.</small>
            )}
          </>
        ) : quota === undefined ? (
          'Checking export allowance…'
        ) : (
          'The counter is unavailable. Allow browser storage to track usage.'
        )}
      </div>
      {out && <Offer why="limit" />}
      {out && quota?.blocked && (
        <button className="btn" onClick={library}>
          Open a saved project
        </button>
      )}
      {formats.map((k, i) => (
        <button
          className="export-row"
          key={k}
          disabled={!!busy || !!(out && quota?.blocked)}
          onClick={() => download(k)}
        >
          {[<FileAudio key={0} />, <Layers3 key={1} />, <Piano key={2} />][i]}
          <span>
            {t[k]}
            <small dir="ltr">{['WAV · 16-bit PCM', 'ZIP · 6 × WAV', 'MIDI · GM'][i]}</small>
          </span>
          {busy === k ? <LoaderCircle className="spin" /> : done === k ? <Check /> : <ArrowDownToLine />}
        </button>
      ))}
      {(plan.studio || hasPack) && (
        <button className="export-row" disabled={!!busy || (!hasPack && identity.demo)} onClick={bundle}>
          <Layers3 />
          <span>
            {hasPack ? 'Download pack again' : 'Project pack'}
            <small>
              {!hasPack && identity.demo
                ? 'Edit or duplicate this demo first.'
                : 'Editable ZIP · Includes private clips, WAV, stems and MIDI'}
            </small>
          </span>
          {busy === 'pack' ? <LoaderCircle className="spin" /> : <ArrowDownToLine />}
        </button>
      )}
      {hasPack && (
        <button
          className="vault-note"
          disabled={!!busy}
          onClick={async () => {
            if (window.confirm('Remove this cached ZIP? You will need Studio access to rebuild it.')) {
              try {
                await forgetPack(identity.revision)
                mark(false)
              } catch {
                ok('failed')
              }
            }
          }}
        >
          Remove cached ZIP from this browser
        </button>
      )}
      {done === 'pack-limit' && (
        <p role="alert">Monthly pack limit reached. WAV, separate tracks and MIDI remain available.</p>
      )}
      {done === 'unavailable' && (
        <p role="alert">Studio access could not be confirmed. Retry this pack without a second charge.</p>
      )}
      {done === 'failed' && <p role="alert">{t.failed}</p>}
      {done === 'missing' && <p role="alert">{t.missingSound}</p>}
      <p>{t.fileTip}</p>
      {!plan.studio && !out && !identity.demo && done && formats.some((k) => k === done) && (
        <Offer why="pack" />
      )}
    </div>
  )
}

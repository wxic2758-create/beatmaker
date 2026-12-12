import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Circle, Square, Upload, RotateCcw, Repeat, Trash2, ChevronDown } from 'lucide-react'
import { Drum, Icon } from './ui'
import { colors, instruments, type Beat } from '@/lib/beat'
import type { Copy } from '@/lib/locales'
import type { Engine } from '@/lib/drum-audio'
import { importSound, readSound, deleteSound, missing, watchDeleted } from '@/lib/local-sounds'

type Props = {
  t: Copy
  board: boolean
  beat: Beat
  engine: () => Engine
  edit: (beat: Beat, key?: string) => boolean
  locked: boolean
  modal: boolean
  recording: boolean
  record: () => void
  capture: (row: number, soft: boolean) => void
}
export default function PadBank({
  t,
  board,
  beat,
  engine,
  edit,
  locked,
  modal,
  recording,
  record,
  capture,
}: Props) {
  const [active, setActive] = useState(0)
  const [loops, setLoops] = useState(0)
  const [editing, setEditing] = useState(false)
  const [lengths, setLengths] = useState<string[]>([])
  const [pending, setPending] = useState(-1)
  const [error, setError] = useState('')
  const [erase, setErase] = useState<number | null>(null)
  const pick = useRef<HTMLInputElement>(null)
  const loading = useRef(0)
  const audio = useRef<Engine | null>(null)
  const latest = useRef(beat)
  latest.current = beat
  const target = useRef(0)
  const touches = useRef(new Map<number, { x: number; y: number }>())
  const ids = beat.voices?.join('|')
  function silence() {
    audio.current?.stopPads()
    setActive(0)
  }
  useEffect(() => {
    let cancelled = false
    setActive(0)
    setLoops(0)
    setErase(null)
    setLengths([])
    const refs = latest.current.voices ?? []
    void Promise.all(
      refs.map(async (id) => {
        if (!id) return ''
        try {
          const sample = await readSound(id)
          return (sample.data.length / sample.rate).toFixed(2) + ' s'
        } catch {
          return 'Missing'
        }
      }),
    ).then((values) => {
      if (!cancelled) setLengths(values)
    })
    window.addEventListener('pagehide', silence)
    const unsubscribe = watchDeleted((id) => {
      if (refs.includes(id)) {
        silence()
        setLengths((v) => refs.map((ref, i) => (ref === id ? 'Missing' : v[i])))
      }
    })
    return () => {
      unsubscribe?.()
      cancelled = true
      audio.current?.stopPads()
      window.removeEventListener('pagehide', silence)
    }
  }, [ids, beat.kit])
  useEffect(() => {
    if (modal || locked) silence()
  }, [modal, locked])
  useEffect(
    () => () => {
      loading.current++
    },
    [],
  )
  function assign(row: number, id: string | null) {
    const current = latest.current
    const voices = instruments.map((_, i) => (row === i ? id : (current.voices?.[i] ?? null)))
    const stored = edit(
      { ...current, voices: voices.some(Boolean) ? voices : undefined },
      id ? 'loadSample' : undefined,
    )
    setError('')
    return stored
  }
  async function load(file: File, row: number) {
    const version = ++loading.current
    const entry = latest.current
    setPending(row)
    setError('')
    try {
      const sample = await importSound(file, engine().ctx)
      if (version !== loading.current || entry !== latest.current) {
        await deleteSound(sample.id)
        if (version === loading.current) setError('The beat changed. Load the clip again.')
        return
      }
      if (!assign(row, sample.id)) {
        await deleteSound(sample.id)
        setError('The sound could not be saved. Free some device storage and try again.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load this clip.')
    } finally {
      if (version === loading.current) setPending(-1)
    }
  }
  async function remove(row: number) {
    const id = beat.voices?.[row]
    if (!id) return
    silence()
    try {
      await deleteSound(id)
      if (latest.current.voices?.[row] === id) assign(row, null)
      setErase(null)
    } catch {
      setError('Could not delete the clip from this browser.')
    }
  }
  function hit(row: number, soft: boolean) {
    if (locked || modal) return
    setError('')
    const bit = 1 << row
    const loop = board && Boolean(loops & bit)
    const end = () => setActive((prev) => prev & ~bit)
    try {
      const player = (audio.current = engine())
      if (loop && active & bit) {
        player.stopPad(row)
        end()
        return
      }
      if (beat.levels[row] === 0) {
        setError('Raise this track’s volume in Mixer to hear the pad.')
        return
      }
      setActive((prev) => prev | bit)
      void player.audition(beat, row, soft, loop, end).catch(() => {
        end()
        setError(beat.voices?.[row] ? missing : t.error)
      })
      if (recording) capture(row, soft)
    } catch {
      end()
      setError(t.error)
    }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        modal ||
        locked ||
        e.repeat ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.isComposing ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return
      if (/^[1-6]$/.test(e.key) || /^Digit[1-6]$/.test(e.code)) {
        e.preventDefault()
        hit(Number(e.code.slice(-1) || e.key) - 1, e.shiftKey)
      }
      if (e.key === 'Escape') silence()
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  })
  return (
    <fieldset className="station pad-station" aria-label={board ? 'Sounds' : 'Drum pads'} disabled={locked}>
      <div className="station-head">
        {board ? (
          <button
            className="station-toggle"
            aria-expanded={editing}
            aria-controls="sound-grid"
            onClick={() => {
              setEditing(!editing)
              setErase(null)
            }}
          >
            <Upload /> Load &amp; loop <ChevronDown />
          </button>
        ) : (
          <span className="pad-hint">
            {recording ? 'Recording to grid' : 'Tap or press 1–6'}
            <span>{recording ? ' · Snaps to nearest step' : ' · Shift for soft hits'}</span>
          </span>
        )}
        {board ? (
          <button className="btn" onClick={silence}>
            <Square />
            Stop all
          </button>
        ) : (
          <button className="btn" aria-pressed={recording} onClick={record}>
            {recording ? <Square /> : <Circle />}
            {recording ? 'Finish' : 'Record hits'}
          </button>
        )}
      </div>
      <input
        ref={pick}
        type="file"
        aria-label="Audio file"
        hidden
        accept="audio/*,.wav,.mp3"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void load(file, target.current)
        }}
      />
      <div className="sound-grid" id="sound-grid">
        {instruments.map((name, row) => {
          const bit = 1 << row
          const custom = beat.voices?.[row]
          return (
            <div className="sound-slot" key={name} style={{ '--track': colors[row] } as CSSProperties}>
              <button
                className={'sound-key' + (active & bit ? ' sounding' : '')}
                aria-keyshortcuts={String(row + 1)}
                onPointerDown={(e) => {
                  if (e.pointerType === 'touch')
                    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
                  else if (e.button === 0) hit(row, e.shiftKey)
                }}
                onPointerMove={(e) => {
                  const origin = touches.current.get(e.pointerId)
                  if (origin && Math.hypot(origin.x - e.clientX, origin.y - e.clientY) > 10)
                    touches.current.delete(e.pointerId)
                }}
                onPointerCancel={(e) => touches.current.delete(e.pointerId)}
                onPointerUp={(e) => {
                  if (e.pointerType === 'touch' && touches.current.delete(e.pointerId)) hit(row, e.shiftKey)
                }}
                onClick={(e) => {
                  if (!e.detail) hit(row, e.shiftKey)
                }}
              >
                <span className="sr-only">Play </span>
                <kbd>{row + 1}</kbd>
                {!!(loops & bit) && (
                  <span className="loop-indicator">
                    <Repeat />
                    <span className="sr-only">Loop on</span>
                  </span>
                )}
                <Drum index={row} />
                <strong>{t[name]}</strong>
                {custom && (
                  <small>{lengths[row] === 'Missing' ? 'Missing' : 'Local · ' + (lengths[row] ?? '…')}</small>
                )}
              </button>
              {board && editing && (
                <div className="sound-controls">
                  <button
                    disabled={pending >= 0}
                    aria-label={'Load ' + t[name]}
                    onClick={() => {
                      target.current = row
                      pick.current?.click()
                    }}
                  >
                    <Upload />
                    {pending === row ? '…' : 'Load'}
                  </button>
                  <Icon
                    title={'Loop ' + t[name]}
                    aria-pressed={!!(loops & bit)}
                    onClick={() => {
                      audio.current?.stopPad(row)
                      setActive((v) => v & ~bit)
                      setLoops((v) => v ^ bit)
                    }}
                  >
                    <Repeat />
                  </Icon>
                  {custom && (
                    <Icon title={'Reset ' + t[name]} onClick={() => assign(row, null)}>
                      <RotateCcw />
                    </Icon>
                  )}
                  {custom && (
                    <Icon title={'Delete local ' + t[name]} onClick={() => setErase(row)}>
                      <Trash2 />
                    </Icon>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
      {erase !== null && (
        <div className="erase-sound">
          <p>
            Delete this local sound from this browser? Saved beats that use it will need a replacement. Reset
            only detaches it from this beat. Saved ZIPs keep a copy until you delete them.
          </p>
          <div className="actions">
            <button className="btn" onClick={() => setErase(null)}>
              Cancel
            </button>
            <button className="btn danger" onClick={() => remove(erase)}>
              Delete sound
            </button>
          </div>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {board && editing && (
        <p>
          10 sec / 8 MB per clip. Audio stays in this browser. Pad loops play live only. Use the grid for
          exports.
        </p>
      )}
    </fieldset>
  )
}

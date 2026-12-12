'use client'
import { useState, useRef, useEffect, useCallback, useMemo, type CSSProperties } from 'react'
import {
  AudioLines,
  Check,
  ChevronDown,
  CircleHelp,
  Dices,
  Download,
  FolderHeart,
  Grid2X2,
  Heart,
  Image as Picture,
  Menu,
  Minus,
  Pause,
  Pencil,
  Play,
  Plus,
  Redo2,
  Share2,
  SkipBack,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  Clock3,
  ArrowUpRight,
  Repeat2,
  X,
} from 'lucide-react'
import {
  type Beat,
  type Letter,
  presets,
  styles,
  instruments,
  colors,
  hasSound,
  position,
  silence,
  vary,
  validBeat,
  pack,
  unpack,
} from '@/lib/beat'
import { Engine } from '@/lib/drum-audio'
import { type Copy, type Key, pathFor } from '@/lib/locales'
import { track } from '@/lib/metrics'
import { Modal, Logo, Icon, Drum, Slider } from './ui'
import Grid from './Grid'
import { HeroCover, LibraryCover, thumbnail } from './Covers'
import { BeatPreview, Share, Export } from './Sharing'

type Panel =
  | 'help'
  | 'saved'
  | 'presets'
  | 'cover'
  | 'rename'
  | 'mixer'
  | 'share'
  | 'export'
  | 'gift'
  | 'menu'
  | 'remove'
  | 'unsafeClear'
type Snapshot = Selection & { time: number }
const savedKey = 'bm.beats.1'
const draftKey = 'bm.draft.1'
const tourKey = 'bm.tips.1'
type Tip = 'introPlay' | 'introEdit' | 'introSave'
const signature = (b: Beat) => pack({ beat: b, note: '' })
function read(key: string) {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null')
  } catch {
    return null
  }
}
function library(): Snapshot[] {
  const items = read(savedKey)
  return Array.isArray(items)
    ? items.filter(
        (i) =>
          i && validBeat(i.beat) && Number.isSafeInteger(i.time) && (!i.source || validBeat(i.source.beat)),
      )
    : []
}
// Keep a note across edits, but never carry it into another beat, even via undo.
// The symbol and the note are both omitted from JSON storage.
const workspace = Symbol('workspace')
type Selection = { beat: Beat; source?: Letter; clearedAt?: number; [workspace]?: symbol }
type Props = {
  t: Copy
  slug: string
  initial: number
  guideTitle: string
  tip?: string
  children: React.ReactNode
}
export default function Studio({ t, slug, initial, guideTitle, tip, children }: Props) {
  const [selection, select] = useState<Selection>({ beat: presets[initial] })
  const { beat: b, source } = selection
  const current = useRef(selection)
  const editingDraft = useRef(false)
  const [letters, incoming] = useState<Letter | null>(null)
  const [original, compare] = useState(false)
  const [saved, setSaved] = useState<Snapshot[]>([])
  const [draft, setDraft] = useState<Selection>()
  const [shareNote, setShareNote] = useState('')
  const [intro, setIntro] = useState<Tip | null>(null)
  const blank = b.grid.every((row) => row === silence)
  const backup = blank && saved.find((item) => item.time === selection.clearedAt)
  const [remove, setRemove] = useState<number | null>(null)
  const [playing, showPlay] = useState(false),
    [step, light] = useState(-1)
  const [volume, setVolume] = useState(80)
  const [panel, open] = useState<Panel | null>(null)
  const [toast, notify] = useState<Key | null>(null)
  const [title, setTitle] = useState('')
  const [tempo, setTempo] = useState(String(b.bpm))
  const [solo, setSolo] = useState(-1)
  // Solo is a monitor setting. Only the explicit mute buttons change the saved mix.
  function monitor(beat: Beat, row = solo) {
    return row === -1 ? beat : { ...beat, muted: 63 ^ (1 << row) }
  }
  function listenTo(row: number) {
    setSolo(row)
    if (running.current) start(monitor(b, row), false)
  }
  const audio = useRef<Engine | null>(null)
  const running = useRef(false)
  const history = useRef<{ past: Selection[]; future: Selection[]; key?: string; time: number }>({
    past: [],
    future: [],
    time: 0,
  })
  const toastId = useRef<number>(0)
  const view = original && source ? source.beat : panel === 'mixer' ? monitor(b) : b
  const pinned = useMemo(() => {
    const id = signature(b)
    return saved.some((item) => signature(item.beat) === id)
  }, [saved, b])
  const say = useCallback((key: Key) => {
    notify(key)
    window.clearTimeout(toastId.current)
    toastId.current = window.setTimeout(() => notify(null), 3100)
  }, [])
  function finishIntro() {
    setIntro(null)
    try {
      localStorage.setItem(tourKey, 'true')
    } catch {}
  }
  function engine() {
    if (!audio.current) {
      audio.current = new Engine()
      audio.current.volume(volume)
    }
    return audio.current
  }
  function stop() {
    running.current = false
    showPlay(false)
    audio.current?.stop()
    light(-1)
  }
  function start(beat: Beat, restart = true, event: 'play' | 'listen' = 'play') {
    try {
      running.current = true
      showPlay(true)
      const ctx = engine()
      const playback = ctx.play(beat, restart)
      const version = ctx.revision
      void playback
        .then(() => {
          if (ctx.revision !== version) return
          track(event)
          if (event === 'play') setIntro((step) => (step === 'introPlay' ? 'introEdit' : step))
        })
        .catch(() => {
          if (ctx.revision === version) {
            stop()
            say('error')
          }
        })
    } catch {
      stop()
      say('error')
    }
  }
  function play() {
    if (running.current) {
      stop()
      return
    }
    const song = panel === 'gift' && letters ? letters.beat : view
    if (!hasSound(song)) {
      say('empty')
      return
    }
    start(song, true, panel === 'gift' ? 'listen' : 'play')
  }
  function hear(row: number, soft = false) {
    if (running.current) return
    try {
      void engine()
        .audition(original ? view : current.current.beat, row, soft)
        .catch(() => say('error'))
    } catch {
      say('error')
    }
  }
  function close() {
    if (panel === 'mixer' && solo !== -1) listenTo(-1)
    if (panel === 'gift') {
      stop()
      window.history.replaceState(null, '', location.pathname + location.search)
      incoming(null)
    }
    open(null)
  }
  function archive(entry: Selection) {
    if (entry.beat.grid.every((row) => row === silence)) return
    const items = library()
    const id = signature(entry.beat)
    const existing = items.find((item) => signature(item.beat) === id)
    if (existing) return existing.time
    const time = Math.max(Date.now(), (items[0]?.time ?? 0) + 1)
    items.unshift({ beat: entry.beat, source: entry.source, time })
    localStorage.setItem(savedKey, JSON.stringify(items))
    setSaved(items)
    return time
  }
  function clearBeat(withBackup = true) {
    let clearedAt: number | undefined
    if (withBackup) {
      try {
        clearedAt = archive(selection)
      } catch {
        open('unsafeClear')
        return
      }
    }
    close()
    stop()
    finishIntro()
    replace({
      beat: { ...b, grid: b.grid.map(() => silence), muted: 0 },
      source,
      clearedAt,
      [workspace]: Symbol(),
    })
  }
  function persist(next: Selection) {
    try {
      // Entering a pattern from the library must not silently replace an unrelated draft.
      if (!editingDraft.current && draft) archive(draft)
      localStorage.setItem(draftKey, JSON.stringify({ ...next, slug }))
      editingDraft.current = true
      setDraft(next)
    } catch {
      say('noStore')
    }
  }
  function install(next: Selection, write = true, restart = false) {
    const mixer = panel === 'mixer' && next.beat.muted === current.current.beat.muted
    if (!mixer) setSolo(-1)
    if (next[workspace] !== current.current[workspace]) setShareNote('')
    select(next)
    current.current = next
    compare(false)
    if (write) persist(next)
    if (running.current) start(mixer ? monitor(next.beat) : next.beat, restart)
  }
  function replace(next: Selection, key?: string, restart = false) {
    const h = history.current,
      now = performance.now()
    if (!key || h.key !== key || (!key.startsWith('paint') && now - h.time > 800))
      h.past = [...h.past.slice(-79), current.current]
    h.key = key
    h.time = now
    h.future = []
    install(next, true, restart)
  }
  function edit(beat: Beat, key?: string) {
    if (original) return
    replace(
      {
        ...current.current,
        beat,
        clearedAt: beat.grid.every((row) => row === silence) ? current.current.clearedAt : undefined,
      },
      key,
    )
    setIntro((step) => step && 'introSave')
    track('edit')
    if (source) track('remix_edit')
  }
  function undo(redo = false) {
    const h = history.current
    const next = (redo ? h.future : h.past).pop()
    if (!next) return
    ;(redo ? h.past : h.future).push(current.current)
    h.key = undefined
    setSolo(-1)
    install(next)
  }
  function changeTempo(n: number) {
    const bpm = Math.round(Math.min(240, Math.max(40, n)))
    if (bpm !== b.bpm) edit({ ...b, bpm }, 'tempo')
    setTempo(String(bpm))
  }
  function save() {
    if (!hasSound(b)) {
      say('empty')
      return
    }
    if (pinned) {
      open('saved')
      return
    }
    try {
      archive(selection)
      finishIntro()
      say('local')
      track('save')
    } catch {
      say('noStore')
    }
  }
  function erase() {
    try {
      if (remove === null) {
        localStorage.removeItem(draftKey)
        setShareNote('')
        setDraft(undefined)
        stop()
        install({ beat: presets[initial] }, false)
        history.current = { past: [], future: [], time: 0 }
      } else {
        const left = library().filter((s) => s.time !== remove)
        localStorage.setItem(savedKey, JSON.stringify(left))
        setSaved(left)
      }
      open('saved')
    } catch {
      say('noStore')
    }
  }
  function choose(next: Selection) {
    if (editingDraft.current && draft && signature(next.beat) !== signature(draft.beat)) {
      try {
        archive(draft)
      } catch {
        say('noStore')
        return false
      }
    }
    replace({ ...next, [workspace]: Symbol() }, undefined, true)
    close()
    setSolo(-1)
    window.scrollTo({ top: 0, behavior: 'instant' })
    return true
  }
  function remix() {
    if (!letters) return
    const wasPlaying = running.current
    const beat = { ...letters.beat, generation: Math.min(9999, letters.beat.generation + 1) }
    // Protect the previous draft before accepting a friend's beat, even on a genre page.
    if (draft) {
      try {
        archive(draft)
        editingDraft.current = true
      } catch {
        say('noStore')
        return
      }
    }
    close()
    setSolo(-1)
    finishIntro()
    replace({ beat, source: { beat: letters.beat, note: '' }, [workspace]: Symbol() })
    if (wasPlaying) start(beat)
    track('remix')
  }
  function handleOutput(kind: 'share' | 'export') {
    if (!hasSound(b)) {
      say('empty')
      return
    }
    if (original) {
      compare(false)
      if (running.current) start(b, false)
    }
    if (kind === 'share') finishIntro()
    notify(null)
    open(kind)
  }
  function switchAB(next: boolean) {
    if (!source) return
    compare(next)
    const target = next ? source.beat : b
    if (!hasSound(target)) {
      stop()
      say('empty')
      return
    }
    start(target, !running.current)
  }
  useEffect(() => {
    document.documentElement.dataset.ready = 'true'
    track('visit')
    const last = read(draftKey)
    const items = library()
    if (!last && !items.length && !read(tourKey) && !location.hash.startsWith('#beat=')) setIntro('introPlay')
    if (last && validBeat(last.beat)) {
      const entry = {
        beat: last.beat,
        clearedAt: last.clearedAt,
        source: validBeat(last.source?.beat) ? { beat: last.source.beat, note: '' } : undefined,
      }
      setDraft(entry)
      if (!slug || last.slug === slug) {
        track('draft_loaded')
        editingDraft.current = true
        current.current = entry
        select(entry)
      }
    }
    setSaved(items)
    function load() {
      if (!location.hash.startsWith('#beat=')) return
      const message = unpack(location.hash)
      if (message) {
        stop()
        setSolo(-1)
        incoming(message)
        open('gift')
        track('open')
        if (message.beat.generation > 0) track('reply_open')
      } else say('invalid')
    }
    function storage(e: StorageEvent) {
      if (e.key === savedKey) setSaved(library())
      if (e.key === draftKey) {
        editingDraft.current = false
        const next = read(draftKey)
        if (!next || validBeat(next.beat))
          setDraft(
            next
              ? {
                  beat: next.beat,
                  clearedAt: next.clearedAt,
                  source: validBeat(next.source?.beat) ? { beat: next.source.beat, note: '' } : undefined,
                }
              : undefined,
          )
      }
    }
    load()
    window.addEventListener('hashchange', load)
    window.addEventListener('storage', storage)
    window.addEventListener('pagehide', stop)
    return () => {
      audio.current?.dispose()
      audio.current = null
      window.clearTimeout(toastId.current)
      window.removeEventListener('hashchange', load)
      window.removeEventListener('storage', storage)
      window.removeEventListener('pagehide', stop)
    }
  }, [slug, say])
  useEffect(() => {
    setTempo(String(b.bpm))
  }, [b.bpm])
  const swing = panel === 'gift' && letters ? letters.beat.swing : view.swing
  useEffect(() => {
    if (!playing) return
    let animation = 0
    function tick() {
      const f = audio.current?.phase() ?? 0
      const s = Math.floor(f * 16)
      light(f < position(s, swing) ? s - 1 : s)
      animation = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(animation)
  }, [playing, swing])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.isComposing ||
        e.repeat
      )
        return
      if (panel && panel !== 'gift') return
      if (
        e.code === 'Space' &&
        !(e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible'))
      ) {
        e.preventDefault()
        play()
        return
      }
      if (panel) return
      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() === 'z') {
          e.preventDefault()
          undo(e.shiftKey)
        }
        if (e.key.toLowerCase() === 's') {
          e.preventDefault()
          save()
        }
      } else if (e.key === '?') open('help')
      else if (/^[1-6]$/.test(e.key)) {
        try {
          void engine()
            .audition(view, +e.key - 1)
            .catch(() => say('error'))
        } catch {
          say('error')
        }
      }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  })
  function volumeTo(v: number) {
    setVolume(v)
    audio.current?.volume(v)
  }
  function name() {
    setTitle(b.name)
    open('rename')
  }
  const choosePreset = (i: number) => choose({ beat: presets[i] })
  const pattern = presets[initial]
  function tryPattern() {
    if (!choosePreset(initial)) return
    if (!running.current) start(pattern)
  }
  const playIcon = playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />
  const buttons = (
    <>
      <a className="active" href="#studio" onClick={close}>
        <AudioLines />
        {t.studio}
      </a>
      <button onClick={() => open('presets')}>
        <Grid2X2 />
        {t.library}
      </button>
      <button onClick={() => open('saved')}>
        <FolderHeart />
        {t.saved}
      </button>
    </>
  )
  const message = toast && (
    <div role="status" className="toast">
      {t[toast]}
    </div>
  )
  const modal = panel
    ? {
        help: t.help,
        presets: t.library,
        rename: t.rename,
        saved: t.saved,
        share: b.generation ? t.reply : t.send,
        export: t.export,
        cover: t.cover,
        mixer: t.mixer,
        gift: t.gift,
        menu: 'beatmaker',
        remove: remove === null ? t.eraseAsk : t.removeAsk,
        unsafeClear: t.unsafeClear,
      }[panel]
    : null
  return (
    <>
      <header id="studio">
        <div className="wrap top">
          <Logo href={pathFor()} />
          <nav>{buttons}</nav>
          <div className="top-actions">
            <div className="utilities">
              <Icon title={t.help} onClick={() => open('help')}>
                <CircleHelp />
              </Icon>
            </div>
            <button className="btn share" aria-label={t.share} onClick={() => handleOutput('share')}>
              <Share2 />
              <span>{t.share}</span>
            </button>
            <button className="btn primary" aria-label={t.export} onClick={() => handleOutput('export')}>
              <Download />
              <span>{t.export}</span>
            </button>
            <Icon title={t.menu} className="mobile-menu" onClick={() => open('menu')}>
              <Menu />
            </Icon>
          </div>
        </div>
      </header>
      <main className="wrap" id="main">
        <section className="hero">
          <HeroCover index={b.cover} />
          <div className="hero-copy">
            <div className={'genre' + (playing ? ' moving' : '')} dir="ltr">
              <span className="meter" aria-hidden="true">
                {[8, 15, 10, 18, 12, 6].map((height, i) => (
                  <i key={i} style={{ height, animationDelay: -i * 0.18 + 's' }} />
                ))}
              </span>
              {styles[b.style][1]}
            </div>
            <div className="song">
              <h1 title={b.name} dir="auto">
                {b.name}
                <span className="sr-only"> · {guideTitle}</span>
              </h1>
              <Icon title={t.rename} disabled={original} onClick={name}>
                <Pencil />
              </Icon>
            </div>
            <div className="hero-actions">
              <button className="glass" onClick={() => open('presets')}>
                <Grid2X2 />
                {t.presets}
                <ChevronDown size={15} />
              </button>
              <button className={'glass heart' + (pinned ? ' active' : '')} onClick={save}>
                <Heart fill={pinned ? 'currentColor' : 'none'} />
                {pinned ? t.saved : t.save}
              </button>
            </div>
          </div>
          <Icon
            className="glass art-change"
            title={t.cover}
            disabled={original}
            onClick={() => open('cover')}
          >
            <Picture />
          </Icon>
        </section>
        {source && (
          <div className="response">
            <div className="compare">
              <button aria-pressed={original} onClick={() => switchAB(true)}>
                {t.original}
              </button>
              <button aria-pressed={!original} onClick={() => switchAB(false)}>
                {t.mine}
              </button>
            </div>
            <button className="btn primary" onClick={() => handleOutput('share')}>
              <Share2 />
              {t.reply}
            </button>
          </div>
        )}
        <section className="machine" id="tool" aria-label={t.seo} data-tool-id="bar-mix">
          <div className="transport">
            <div className="playback" dir="ltr">
              <Icon title={playing ? t.stop : t.play} className="play" data-tool-primary onClick={play}>
                {playIcon}
              </Icon>
              <Icon
                title={t.restart}
                onClick={() => {
                  if (hasSound(view)) start(view)
                  else say('empty')
                }}
              >
                <SkipBack size={19} fill="currentColor" />
              </Icon>
            </div>
            <div className="bpm" dir="ltr">
              <Icon
                title={t.tempo + ' −'}
                disabled={original || b.bpm <= 40}
                onClick={() => changeTempo(b.bpm - 1)}
              >
                <Minus />
              </Icon>
              <label>
                <input
                  aria-label={t.tempo}
                  type="number"
                  min={40}
                  max={240}
                  disabled={original}
                  value={original ? view.bpm : tempo}
                  inputMode="numeric"
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const v = e.target.value
                    setTempo(v)
                    if (+v >= 40 && +v <= 240) changeTempo(+v)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                  }}
                  onBlur={() => changeTempo(tempo ? +tempo : b.bpm)}
                />
                BPM
              </label>
              <Icon
                title={t.tempo + ' +'}
                disabled={original || b.bpm >= 240}
                onClick={() => changeTempo(b.bpm + 1)}
              >
                <Plus />
              </Icon>
            </div>
            <div className="swing">
              <span>{t.swing}</span>
              <Slider
                label={t.swing}
                disabled={original}
                max={50}
                value={view.swing}
                onChange={(n) => edit({ ...b, swing: n }, 'swing')}
              />
              <output dir="ltr">{view.swing}%</output>
            </div>
            <div className="volume">
              <Icon title={t.volume} onClick={() => volumeTo(volume ? 0 : 80)}>
                {volume ? <Volume2 /> : <VolumeX />}
              </Icon>
              <Slider label={t.volume} value={volume} onChange={volumeTo} />
            </div>
            <div className="history">
              <Icon title={t.undo} disabled={!history.current.past.length} onClick={() => undo()}>
                <Undo2 />
              </Icon>
              <Icon title={t.redo} disabled={!history.current.future.length} onClick={() => undo(true)}>
                <Redo2 />
              </Icon>
            </div>
            <button
              className="btn random"
              disabled={original}
              aria-label={t.random}
              onClick={() => edit(vary(b))}
            >
              <Dices />
              <span>{t.random}</span>
            </button>
            <Icon className="clear" disabled={original || blank} title={t.clear} onClick={() => clearBeat()}>
              <Trash2 />
            </Icon>
          </div>
          <Grid
            t={t}
            guidance={
              !original &&
              (backup ? (
                <div className="guidance restore" role="status">
                  {t.cleared}
                  <button onClick={() => choose({ beat: backup.beat, source: backup.source })}>
                    <Undo2 />
                    {t.restoreBeat}
                  </button>
                </div>
              ) : (
                intro &&
                !blank && (
                  <div className="guidance">
                    <span aria-hidden="true" className="progress">
                      {['introPlay', 'introEdit', 'introSave'].indexOf(intro) + 1} / 3
                    </span>
                    <span role="status">{t[intro]}</span>
                    <Icon title={t.dismissIntro} onClick={finishIntro}>
                      <X />
                    </Icon>
                  </div>
                )
              ))
            }
            readOnly={original || panel === 'mixer'}
            b={view}
            step={step}
            edit={edit}
            hear={hear}
            open={open}
          />
        </section>
        <section className="explore" id="library">
          <h2>{t.library}</h2>
          <div className="collection">
            {styles.map(([slug, genre, name], i) => (
              <a href={pathFor('beats/' + slug)} key={slug} className="tile">
                <LibraryCover index={i} />
                <div>
                  <strong>{genre}</strong>
                  <small>
                    {name} · {presets[i].bpm} BPM
                  </small>
                </div>
                <ArrowUpRight />
              </a>
            ))}
          </div>
        </section>
        <section className="guide" id="guide">
          <div>
            <h2>{guideTitle}</h2>
            <p>{tip || t.desc}</p>
            {!tip && (
              <button className="btn guide-share" onClick={() => handleOutput('share')}>
                <Share2 />
                {t.sendFriend}
              </button>
            )}
            {tip && (
              <div className="recipe">
                <button onClick={tryPattern}>
                  <Play size={15} fill="currentColor" />
                  {t.try} · {pattern.bpm} BPM
                </button>
                <dl>
                  {instruments.map((id, row) => (
                    <div key={id}>
                      <dt>{t[id]}</dt>
                      <dd dir="ltr">
                        {Array.from(pattern.grid[row], (v, i) =>
                          v === '0' ? null : i + 1 + (v === '2' ? '°' : ''),
                        )
                          .filter(Boolean)
                          .join(' · ')}
                      </dd>
                    </div>
                  ))}
                </dl>
                <small>
                  ° {t.soft} · {t.swing} {pattern.swing}%
                </small>
              </div>
            )}
          </div>
          <div>{children}</div>
        </section>
      </main>
      {!panel && message}

      {modal && (
        <Modal key={panel} t={t} title={modal} close={close} wide={panel === 'presets' || panel === 'cover'}>
          {message}
          {panel === 'menu' && (
            <div className="menu stack">
              {buttons}
              <button onClick={() => open('help')}>
                <CircleHelp />
                {t.help}
              </button>
            </div>
          )}
          {panel === 'share' && (
            <Share
              b={b}
              t={t}
              step={step}
              playing={playing}
              play={play}
              note={shareNote}
              setNote={setShareNote}
            />
          )}
          {panel === 'export' && <Export b={b} t={t} engine={engine} />}
          {panel === 'gift' && letters && (
            <div className="stack gift">
              <BeatPreview b={letters.beat} step={step} />
              {letters.note && <blockquote dir="auto">{letters.note}</blockquote>}
              <div className="actions">
                <button className="btn primary" onClick={play}>
                  {playIcon}
                  {playing ? t.stop : t.play}
                </button>
                <button className="btn" onClick={remix}>
                  <Repeat2 />
                  {t.remix}
                </button>
              </div>
            </div>
          )}
          {panel === 'help' && (
            <div className="stack help">
              <div className="gesture-guide">
                <h3>{t.gestures}</h3>
                <p>{t.tapHint}</p>
                <p>{t.drawHint}</p>
                <p>{t.holdHint}</p>
                <p className="page-hint">{t.pageHint}</p>
              </div>
              <p>{t.lesson}</p>
              <p className="desktop-hint">{t.sound}</p>
              <p>{t.swingTip}</p>
              <p>{t.saveHelp}</p>
              {[
                [t.play + ' / ' + t.stop, 'Space'],
                [t.edit, '↑ ↓ ← → · Enter'],
                [t.soft, 'Shift + ↵'],
                [t.undo, '⌘ / Ctrl + Z'],
                [t.save, '⌘ / Ctrl + S'],
                [t.kit, '1 – 6'],
              ].map(([a, k]) => (
                <div className="between desktop-hint" key={k}>
                  {a}
                  <kbd>{k}</kbd>
                </div>
              ))}
            </div>
          )}
          {panel === 'rename' && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault()
                if (title.trim()) {
                  edit({ ...b, name: title.trim() })
                  close()
                }
              }}
            >
              <label>
                {t.beatName}
                <input
                  dir="auto"
                  autoFocus
                  onFocus={(e) => e.target.select()}
                  maxLength={48}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <button className="btn primary" disabled={!title.trim()}>
                {t.done}
              </button>
            </form>
          )}
          {(panel === 'presets' || panel === 'cover') && (
            <div className="gallery">
              {styles.map(([, genre, name], i) => (
                <button
                  key={name}
                  className="tile"
                  aria-pressed={(panel === 'cover' ? b.cover : b.style) === i}
                  onClick={() => {
                    if (panel === 'cover') {
                      edit({ ...b, cover: i })
                      close()
                    } else choosePreset(i)
                  }}
                >
                  <img src={thumbnail(i)} alt="" />
                  <div>
                    <strong>{name}</strong>
                    {panel === 'presets' && (
                      <small>
                        {genre} · {presets[i].bpm} BPM
                      </small>
                    )}
                  </div>
                  {(panel === 'cover' ? b.cover : b.style) === i && <Check />}
                </button>
              ))}
            </div>
          )}
          {panel === 'mixer' && (
            <div className="stack">
              <div className="between">
                <p>{t.monitorTip}</p>
                <Icon title={playing ? t.stop : t.play} className="play" onClick={play}>
                  {playIcon}
                </Icon>
              </div>
              {instruments.map((id, i) => (
                <div key={id} className="mix-row" style={{ '--track': colors[i] } as CSSProperties}>
                  <Drum index={i} />
                  <span>{t[id]}</span>
                  <Slider
                    label={t.volume + ' · ' + t[id]}
                    value={b.levels[i]}
                    onChange={(v) =>
                      edit({ ...b, levels: b.levels.map((n, r) => (r === i ? v : n)) }, 'level' + i)
                    }
                  />
                  <Icon
                    title={t.mute + ' · ' + t[id]}
                    aria-pressed={!!(b.muted & (1 << i))}
                    onClick={() => edit({ ...b, muted: b.muted ^ (1 << i) })}
                  >
                    M
                  </Icon>
                  <Icon
                    title={t.solo + ' · ' + t[id]}
                    aria-pressed={solo === i}
                    onClick={() => listenTo(solo === i ? -1 : i)}
                  >
                    S
                  </Icon>
                </div>
              ))}
            </div>
          )}
          {panel === 'unsafeClear' && (
            <div className="stack">
              <p>{t.unsafeHint}</p>
              <div className="actions">
                <button className="btn" onClick={close}>
                  {t.cancel}
                </button>
                <button className="btn danger" onClick={() => clearBeat(false)}>
                  {t.clear}
                </button>
              </div>
            </div>
          )}
          {panel === 'remove' && (
            <div className="actions">
              <button className="btn" onClick={() => open('saved')}>
                {t.cancel}
              </button>
              <button className="btn danger" onClick={erase}>
                {t.remove}
              </button>
            </div>
          )}
          {panel === 'saved' && (
            <div className="stack">
              <p>{t.storageTip}</p>
              {draft && (
                <div className="saved-row">
                  <button onClick={() => choose(draft)}>
                    <Clock3 />
                    <span>
                      {t.draft} · {draft.beat.name}
                    </span>
                  </button>
                  <Icon
                    title={t.erase}
                    onClick={() => {
                      setRemove(null)
                      open('remove')
                    }}
                  >
                    <Trash2 />
                  </Icon>
                </div>
              )}
              {saved.length === 0 && <p>{t.noSaved}</p>}
              {saved.map(({ beat, source, time }) => (
                <div className="saved-row" key={time}>
                  <button onClick={() => choose({ beat, source })}>
                    <img alt="" src={thumbnail(beat.cover)} />
                    <span dir="auto">
                      {beat.name}
                      <small>
                        {beat.bpm} BPM ·{' '}
                        {new Intl.DateTimeFormat(undefined, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        }).format(time)}
                      </small>
                    </span>
                  </button>
                  <Icon
                    title={t.remove + ' · ' + beat.name}
                    onClick={() => {
                      setRemove(time)
                      open('remove')
                    }}
                  >
                    <Trash2 />
                  </Icon>
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}
    </>
  )
}

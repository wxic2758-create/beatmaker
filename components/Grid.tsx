'use client'
import { useRef, useState, useEffect, type CSSProperties } from 'react'
import {
  ChevronDown,
  Volume2,
  VolumeX,
  SlidersHorizontal,
  MousePointer2,
  Keyboard,
  Hand,
  Check,
} from 'lucide-react'
import { kits, changeStep, colors, instruments, type Beat } from '@/lib/beat'
import type { Copy } from '@/lib/locales'
import { Drum, Icon } from './ui'
import './grid-touch.css'

type Props = {
  t: Copy
  readOnly: boolean
  b: Beat
  step: number
  guidance?: React.ReactNode
  edit: (b: Beat, group?: string) => void
  hear: (row: number, soft?: boolean) => void
  open: (m: 'help' | 'mixer') => void
}
const steps = Array.from({ length: 16 }, (_, i) => i)
export default function Grid({ t, readOnly, b, step, guidance, edit, hear, open }: Props) {
  const kitNames = kits.map((k) => k + ' Kit')
  const [page, setPage] = useState(0)
  const [kitMenu, setMenu] = useState(false)
  const [focus, setFocus] = useState(0)
  const menu = useRef<HTMLDivElement>(null)
  const current = useRef(b)
  current.current = b
  const gesture = useRef<{
    id: number
    row: number
    col: number
    value: string
    key: string
    timer?: number
    pending?: { x: number; y: number }
  }>(null)
  function end() {
    if (gesture.current) clearTimeout(gesture.current.timer)
    gesture.current = null
  }
  useEffect(() => {
    function away(e: Event) {
      if (!menu.current?.contains(e.target as Node)) setMenu(false)
      if (gesture.current) end()
    }
    function esc(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenu(false)
    }
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    window.addEventListener('blur', end)
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('keydown', esc)
    return () => {
      end()
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      window.removeEventListener('blur', end)
      document.removeEventListener('pointerdown', away, true)
      document.removeEventListener('keydown', esc)
    }
  }, [page, readOnly])
  function write(row: number, col: number, value: string, key?: string, from = col) {
    const beat = current.current
    let next = beat
    for (let i = Math.min(from, col); i <= Math.max(from, col); i++) {
      if (next.grid[row][i] !== value) next = changeStep(next, row, i, value)
    }
    if (beat === next) return
    current.current = next
    edit(next, key)
    if (value !== '0' && !(beat.muted & (1 << row))) hear(row, value === '2')
  }
  function paint(e: React.PointerEvent) {
    const g = gesture.current
    if (readOnly || !g || e.pointerId !== g.id) return
    // Let a vertical swipe scroll the page without sounding or changing the first pad.
    if (g.pending) {
      const dx = Math.abs(e.clientX - g.pending.x)
      const dy = Math.abs(e.clientY - g.pending.y)
      if (Math.max(dx, dy) < 8) return
      if (dy >= dx) return end()
      clearTimeout(g.timer)
      g.pending = undefined
      write(g.row, g.col, g.value, g.key)
    }
    const target = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null
    if (!target?.classList.contains('pad')) return
    const row = Number(target.dataset.track),
      col = Number(target.dataset.step) - 1
    if (g.row === row && g.col === col) return
    if (e.pointerType === 'touch' && row !== g.row) return
    clearTimeout(g.timer)
    write(row, col, g.value, g.key, g.row === row ? g.col : col)
    g.row = row
    g.col = col
  }
  function toggle(r: number, i: number, soft = false) {
    const v = soft ? '2' : '1'
    write(r, i, b.grid[r][i] !== '0' && !soft ? '0' : b.grid[r][i] === v ? '0' : v)
  }
  return (
    <>
      <div
        className="seq"
        data-page={page}
        onPointerMove={paint}
        onPointerUp={(e) => {
          const g = gesture.current
          if (!g || g.id !== e.pointerId) return
          if (g.pending && !readOnly) write(g.row, g.col, g.value, g.key)
          end()
        }}
        onLostPointerCapture={end}
        dir="ltr"
      >
        <div className="seq-head">
          <div className="kit" ref={menu}>
            <button
              disabled={readOnly}
              aria-label={kitNames[b.kit] + ' · ' + t.kit}
              aria-expanded={kitMenu}
              onClick={() => setMenu(!kitMenu)}
            >
              {kitNames[b.kit]}
              <ChevronDown size={15} />
            </button>
            {!readOnly && kitMenu && (
              <div className="kit-menu">
                {kitNames.map((k, i) => (
                  <button
                    key={k}
                    onClick={() => {
                      edit({ ...b, kit: i })
                      setMenu(false)
                    }}
                  >
                    {k}
                    {i === b.kit && <Check size={15} />}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="step-tabs">
            {[0, 1].map((i) => (
              <button
                key={i}
                aria-pressed={page === i}
                className={step >= 0 && Math.floor(step / 8) === i ? 'now' : ''}
                onClick={() => {
                  setPage(i)
                  setFocus(i * 8)
                }}
              >
                {i ? '9 – 16' : '1 – 8'}
              </button>
            ))}
          </div>
          <div className="numbers">
            {steps.map((i) => (
              <span data-half={i >> 3} key={i} className={i === step ? 'lit' : ''}>
                {i + 1}
              </span>
            ))}
          </div>
        </div>
        {instruments.map((id, r) => {
          const muted = !!(b.muted & (1 << r))
          return (
            <div
              key={id}
              data-row={id}
              className={'voice' + (muted ? ' muted' : '')}
              style={{ '--track': colors[r] } as CSSProperties}
            >
              <div className="instrument">
                <button className="drum" title={t[id]} onClick={() => hear(r)}>
                  <Drum index={r} />
                  <span dir="auto">{t[id]}</span>
                </button>
                <Icon
                  disabled={readOnly}
                  title={t.mute + ' · ' + t[id]}
                  aria-pressed={muted}
                  onClick={() => edit({ ...b, muted: b.muted ^ (1 << r) })}
                >
                  {muted ? <VolumeX /> : <Volume2 />}
                </Icon>
              </div>
              <div className="pads">
                {steps.map((i) => {
                  const v = b.grid[r][i]
                  return (
                    <button
                      disabled={readOnly}
                      key={i}
                      data-step={i + 1}
                      data-track={r}
                      data-half={i >> 3}
                      data-value={v}
                      aria-pressed={v !== '0'}
                      aria-label={t[id] + ' · ' + t.step + ' ' + (i + 1) + (v === '2' ? ' · ' + t.soft : '')}
                      className={'pad' + (step === i ? ' lit' : '')}
                      tabIndex={focus === r * 16 + i ? 0 : -1}
                      onFocus={() => setFocus(r * 16 + i)}
                      onContextMenu={(e) => e.preventDefault()}
                      onPointerDown={(e) => {
                        if (readOnly || e.button !== 0 || !e.isPrimary || gesture.current) return
                        const touch = e.pointerType === 'touch'
                        // Touch pointers already have implicit capture on the initial pad.
                        if (!touch) e.currentTarget.setPointerCapture(e.pointerId)
                        const key = 'paint' + e.timeStamp
                        const value = e.shiftKey ? (v === '2' ? '0' : '2') : v === '0' ? '1' : '0'
                        gesture.current = {
                          id: e.pointerId,
                          row: r,
                          col: i,
                          key,
                          value,
                          pending: touch ? { x: e.clientX, y: e.clientY } : undefined,
                        }
                        if (!touch) write(r, i, value, key)
                        if (!e.shiftKey)
                          gesture.current.timer = window.setTimeout(() => {
                            if (gesture.current) {
                              gesture.current.pending = undefined
                              gesture.current.value = '2'
                              write(r, i, '2', key)
                            }
                          }, 480)
                      }}
                      onClick={(e) => {
                        if (!e.detail) toggle(r, i, e.shiftKey)
                      }}
                      onKeyDown={(e) => {
                        if (e.shiftKey && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault()
                          toggle(r, i, true)
                          return
                        }
                        const next = (
                          { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -16, ArrowDown: 16 } as Record<
                            string,
                            number
                          >
                        )[e.key]
                        if (!next) return
                        e.preventDefault()
                        const item = (r * 16 + i + next + 96) % 96
                        const target = e.currentTarget
                          .closest('.seq')!
                          .querySelectorAll<HTMLButtonElement>('.pad')[item]
                        setPage((item % 16) >> 3)
                        requestAnimationFrame(() => target.focus())
                      }}
                    />
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      <div className="tips">
        {guidance || (
          <>
            <span>
              <MousePointer2 size={16} />
              {t.hint}
            </span>
            <span className="soft-tip">
              <kbd>Shift</kbd> + <MousePointer2 size={15} /> {t.shift}
            </span>
          </>
        )}
        <button disabled={readOnly} onClick={() => open('mixer')}>
          <SlidersHorizontal />
          {t.mixer}
        </button>
        <button className="keyboard-help" onClick={() => open('help')}>
          <Keyboard />
          {t.keys}
        </button>
        <button className="gesture-help" onClick={() => open('help')}>
          <Hand />
          {t.gestures}
        </button>
      </div>
    </>
  )
}

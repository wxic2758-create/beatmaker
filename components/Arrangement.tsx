import { useRef, useState } from 'react'
import { access, paidUse, useAccess } from '@/lib/access'
import { catalog } from '@/lib/plans.mjs'
import { Offer } from './Plans'
import { Plus, Copy, ArrowLeft, ArrowRight, Trash2, ChevronDown } from 'lucide-react'
import { maxBars, maxPatterns, names, sequenceOf, silence, type Beat } from '@/lib/beat'
import { Icon } from './ui'

type Props = {
  beat: Beat
  edit: (b: Beat) => void
  bar: number
  playing: boolean
  stop: () => void
  locked: boolean
}
export default function Arrangement({ beat, edit, bar, playing, stop, locked }: Props) {
  const seq = sequenceOf(beat)
  const { patterns, order, slot, song } = seq
  const [selected, select] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const [plan, setPlan] = useAccess()
  const [prompt, warn] = useState(false)
  const [busy, checking] = useState(false)
  const current = useRef(beat)
  current.current = beat
  async function append() {
    if (order.length >= maxBars) return
    if (order.length >= catalog.freeBars) {
      checking(true)
      const grant = await access('extend')
      checking(false)
      setPlan(grant)
      if (current.current !== beat) return
      if (!grant.studio) {
        warn(true)
        return
      }
      paidUse()
    }
    warn(false)
    select(order.length)
    change({ order: [...order, slot] })
  }
  const index = Math.min(selected, order.length - 1)
  function change(patch: Partial<typeof seq>) {
    if (playing) stop()
    const next = { ...seq, ...patch }
    edit({ ...beat, sequence: next, grid: next.patterns[next.slot] })
  }
  function create(copy: boolean) {
    const pattern = copy ? beat.grid.slice() : beat.grid.map(() => silence)
    change({ patterns: [...patterns, pattern], slot: patterns.length, song: false })
  }
  function move(direction: number) {
    const target = index + direction
    const next = order.slice()
    next.splice(target, 0, ...next.splice(index, 1))
    change({ order: next })
    select(target)
  }
  return (
    <fieldset className="station arranger" aria-label="Patterns and song" disabled={locked}>
      <div className="station-head">
        <div className="compare">
          <button aria-pressed={!song} onClick={() => change({ song: false })}>
            Pattern {!expanded && names[slot]}
          </button>
          <button aria-pressed={song} onClick={() => change({ song: true })}>
            Song
            {!expanded && (
              <span>
                {song && playing
                  ? bar + 1 + '/' + order.length
                  : order.length + (order.length === 1 ? ' bar' : ' bars')}
              </span>
            )}
          </button>
        </div>
        <button
          className="station-toggle"
          aria-expanded={expanded}
          aria-controls="arrange-options"
          onClick={() => {
            warn(false)
            setExpanded(!expanded)
          }}
        >
          Arrange <ChevronDown />
        </button>
      </div>
      <div id="arrange-options" className="arrange-options" hidden={!expanded}>
        <div className="pattern-bank">
          {patterns.map((lines, i) => (
            <button
              key={i}
              aria-label={'Pattern ' + names[i]}
              aria-pressed={i === slot}
              onClick={() => change({ slot: i, song: false })}
            >
              {names[i]}
              <span className="pattern-wave" aria-hidden="true">
                {Array.from({ length: 16 }, (_, j) => (
                  <i key={j} style={{ height: 2 + lines.filter((line) => line[j] !== '0').length * 3 }} />
                ))}
              </span>
            </button>
          ))}
          <button className="btn" disabled={patterns.length === maxPatterns} onClick={() => create(true)}>
            <Copy />
            Duplicate
          </button>
          <button className="btn" disabled={patterns.length === maxPatterns} onClick={() => create(false)}>
            <Plus />
            New
          </button>
        </div>
        <div className="station-head">
          <strong>
            Bar order · {order.length} /{' '}
            {plan.studio || order.length > catalog.freeBars ? maxBars : catalog.freeBars}
          </strong>
          <button className="append-bar" disabled={busy || order.length === maxBars} onClick={append}>
            <Plus />
            Add bar {names[slot]}
          </button>
        </div>
        {prompt &&
          !plan.studio &&
          order.length >= catalog.freeBars &&
          (plan.unavailable ? (
            <p role="alert">
              Could not verify Studio access. Your existing bars are still here. Please retry.
            </p>
          ) : (
            <Offer why="bars" />
          ))}
        <div className="bar-order">
          {order.map((value, i) => (
            <button
              key={i}
              aria-pressed={index === i}
              className={song && playing && bar === i ? 'sounding' : ''}
              onClick={() => select(i)}
            >
              <span className="sr-only">Bar </span>
              <small>{i + 1}</small>
              {names[value]}
            </button>
          ))}
        </div>
        <div className="bar-actions">
          <span>Bar {index + 1}</span>
          <Icon title="Move bar left" disabled={index === 0} onClick={() => move(-1)}>
            <ArrowLeft />
          </Icon>
          <Icon title="Move bar right" disabled={index === order.length - 1} onClick={() => move(1)}>
            <ArrowRight />
          </Icon>
          <button
            disabled={order[index] === slot}
            onClick={() => change({ order: order.map((v, i) => (i === index ? slot : v)) })}
          >
            Replace with {names[slot]}
          </button>
          <Icon
            title="Remove bar"
            disabled={order.length === 1}
            onClick={() => {
              select(Math.max(0, index - 1))
              change({ order: order.filter((_, i) => i !== index) })
            }}
          >
            <Trash2 />
          </Icon>
        </div>
        <p>
          {song
            ? 'Song mode plays and exports the bar order. Select a pattern to edit it.'
            : 'Editing ' +
              names[slot] +
              '. Add it to the order, then choose Song to play or export all bars.'}
        </p>
      </div>
    </fieldset>
  )
}

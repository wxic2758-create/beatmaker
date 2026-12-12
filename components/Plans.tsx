'use client'
import { useEffect, useState } from 'react'
import { ArrowRight, Check, Music2, Layers3 } from 'lucide-react'
import { catalog as c, usd, annualSavings } from '@/lib/plans.mjs'
import { useAccess, usage, type Quota } from '@/lib/access'
import { track } from '@/lib/metrics'
import './plans.css'

const messages = {
  limit: 'Studio removes the daily limit for standard exports. Already exported projects stay available.',
  bars:
    'Arrange up to ' +
    c.studioBars +
    ' bars with Studio. Keep working with your first ' +
    c.freeBars +
    ' bars for free.',
  version:
    'Keep up to ' +
    c.versions +
    ' restorable versions per project with Studio. Your current beat stays saved locally.',
  kit: 'Reuse up to ' + c.kits + ' custom kits with Studio. Loading samples into this beat stays free.',
  pack: 'Studio adds editable project packs with audio, stems and MIDI. Standard formats stay free.',
}
export type Reason = keyof typeof messages
export function Offer({ why }: { why: Reason }) {
  useEffect(() => {
    track('studio_prompt')
  }, [why])
  return (
    <div className="offer" role="status">
      <p>{messages[why]}</p>
      <a href="/pricing/" onClick={() => track('studio_interest')}>
        See Studio plans <ArrowRight size={15} />
      </a>
    </div>
  )
}
export function Plans() {
  const [plan] = useAccess()
  const [quota, setQuota] = useState<Quota>()
  useEffect(() => {
    const get = () =>
      usage({ project: '', revision: '' }, plan.enforce)
        .then(setQuota)
        .catch(() => setQuota(undefined))
    void get()
    const timer = setInterval(get, 15000)
    const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('bm.usage') : null
    if (channel) channel.onmessage = get
    return () => {
      clearInterval(timer)
      channel?.close()
    }
  }, [plan.enforce])
  const free = [
    c.dayProjects + ' different projects per day',
    'Full WAV, six aligned stems and MIDI',
    'Up to ' + c.freeBars + ' bars with the sequencer',
    'Samples, drum pads, local saves and remix links',
  ]
  const studio = [
    'Standard exports without a daily limit',
    'Arrangements up to ' + c.studioBars + ' bars',
    c.projects + ' local projects · ' + c.versions + ' versions each',
    c.kits + ' reusable custom drum kits',
    c.monthlyPacks + ' editable project packs per month',
  ]
  return (
    <>
      <p className="plan-intro">Start with a loop. Keep your mix, stems and MIDI for free.</p>
      <div className="plans">
        <section>
          <h2>
            <Music2 /> Free
          </h2>
          <div className="rate">
            $0 <span>· no account required</span>
          </div>
          <p>
            {plan.studio
              ? 'Included with Studio'
              : quota && plan.meter
                ? quota.remaining + ' of ' + c.dayProjects + ' left today · resets at ' + c.freeReset
                : 'Daily allowance per browser'}
          </p>
          <ul>
            {free.map((v) => (
              <li key={v}>
                <Check />
                {v}
              </li>
            ))}
          </ul>
          <a className="btn primary" href="/">
            Open beat maker <ArrowRight size={16} />
          </a>
        </section>
        <section className="studio-plan" id="studio-plan">
          <h2>
            <Layers3 /> Studio{' '}
            <small>{plan.studio ? 'Active' : plan.checkout ? 'Studio' : 'Coming soon'}</small>
          </h2>
          <div className="rate">
            {usd(c.monthly)} <span>/ month</span>
          </div>
          <p>
            or <strong>{usd(c.annual)} / year</strong> · Save {usd(annualSavings)} a year
          </p>
          <ul>
            {studio.map((v) => (
              <li key={v}>
                <Check />
                {v}
              </li>
            ))}
          </ul>
          {plan.studio ? (
            <p>
              {plan.remaining} packs left · resets {new Date(plan.reset!).toLocaleString('en-US')}.{' '}
              {plan.renewing ? 'Current term ends' : 'Access ends'}{' '}
              {new Date(plan.expires!).toLocaleDateString('en-US')}
            </p>
          ) : (
            <p>Checkout is not open. No payment is due.</p>
          )}
        </section>
      </div>
      {plan.meter && !plan.enforce && !plan.studio && (
        <p className="grace">
          The free counter is informational for now. You can still export after reaching the daily allowance.
        </p>
      )}
      <div className="plan-notes">
        <h2>What counts as an export?</h2>
        <p>
          The first successful export of a distinct project counts once per local day in this browser. Edit it
          or switch formats at no extra cost that day. Unchanged re-downloads, built-in demos and failed
          attempts don’t count. New projects and duplicates count separately. Monthly pack usage is separate.
        </p>
        <h2>How will billing work?</h2>
        <p>
          Prices are in {c.currency}. The first charge and each renewal are {usd(c.monthly)} monthly or{' '}
          {usd(c.annual)} yearly, billed in full. {c.cancellation} Pack allowances reset {c.packReset}, even
          on annual plans. Unused packs don’t roll over.
        </p>
        <h2>Where do my projects live?</h2>
        <p>
          Beats, kits, versions and cached packs stay in this browser. Clearing site data removes them. A
          project pack includes a restorable project, private clips, six WAV stems, the full mix and MIDI.
          Download a backup from My beats before clearing storage. Share links omit private samples. Use audio
          you have permission to use.
        </p>
      </div>
    </>
  )
}

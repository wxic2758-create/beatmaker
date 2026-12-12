'use client'
import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { type Copy, pathFor } from '@/lib/locales'
import type { Info } from '@/lib/site'
import { Logo } from './ui'
export default function InfoPage({ t, slug }: { t: Copy; slug: Info }) {
  const [status, send] = useState('')
  const home = pathFor()
  const lines = {
    privacy: [t.storageTip, t.policy, t.privacyData, t.contactTip],
    terms: [t.rules, t.cost],
    about: [t.aboutDesc, t.shareTip, t.bar, t.fileTip, t.storageTip],
    pricing: [t.cost, t.desc],
    contact: [t.contactTip],
  }[slug]
  return (
    <>
      <header>
        <div className="wrap top">
          <Logo href={home} />
        </div>
      </header>
      <main id="main" className="wrap article">
        <a href={home}>
          <ArrowLeft size={16} />
          {t.back}
        </a>
        <h1>{t[slug]}</h1>
        {lines.map((p) => (
          <p key={p}>{p}</p>
        ))}
        {slug === 'contact' && (
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault()
              const form = e.currentTarget
              send('busy')
              try {
                const res = await fetch('/api/_site/contact', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(Object.fromEntries(new FormData(form))),
                })
                if (!res.ok || !(await res.json()).ok) throw Error()
                form.reset()
                send('sent')
              } catch {
                send('failed')
              }
            }}
          >
            <label>
              {t.email}
              <input type="email" name="email" autoComplete="email" required maxLength={320} />
            </label>
            <label>
              {t.message}
              <textarea name="message" required maxLength={8000} />
            </label>
            <button className="btn primary" disabled={status === 'busy'}>
              {t.submit}
            </button>
            <p role="status">{status === 'sent' ? t.sent : status === 'failed' ? t.failed : ''}</p>
          </form>
        )}
        {slug === 'pricing' && (
          <a className="btn primary" href={home}>
            {t.studio}
          </a>
        )}
      </main>
    </>
  )
}

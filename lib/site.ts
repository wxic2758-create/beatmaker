import { styles, presets, kits, instruments, type Beat } from './beat'
import t from '@/i18n/en.json'
import { pathFor, type Copy } from './locales'
import type { Metadata } from 'next'
import { toolFor, tools, toolSlugs } from './studio-tools'
import { pricingSummary } from './plans.mjs'
export const origin = (process.env.NEXT_PUBLIC_SITE_URL || 'https://freebeatstudio.com').replace(/\/$/, '')
export const preview = /preview|localhost|workers\.dev/.test(origin)
export const info = ['about', 'contact', 'pricing', 'privacy', 'terms'] as const
export type Info = (typeof info)[number]
export const patterns = styles.map(([slug]) => 'beats/' + slug)
export const slugs = ['', ...patterns, ...toolSlugs, ...info]
export const indexed = ['', ...patterns, ...toolSlugs, 'about', 'pricing']
export function heading(t: Copy, slug: string) {
  const tool = toolFor(slug)
  if (tool) return tools[tool].heading
  const i = patterns.indexOf(slug)
  return i >= 0 ? t.styleTitle.replace('{style}', styles[i][1]) : slug ? t[slug as Info] : t.seo
}
function hitSteps(t: Copy, beat: Beat, drum: 'kick' | 'snare') {
  const steps = Array.from(beat.grid[instruments.indexOf(drum)], (hit, i) => {
    const step = String(i + 1)
    return hit === '0' ? '' : hit === '2' ? t.softStep.replace('{step}', step) : step
  }).filter(Boolean)
  return (steps.length === 1 ? 'step ' : 'steps ') + new Intl.ListFormat('en').format(steps)
}
export function patternTip(t: Copy, index: number) {
  const id = styles[index][0]
  const beat = presets[index]
  const tip = t[`${id}Tip` as const]
  if (id === 'disco') {
    const hats = beat.grid[instruments.indexOf('hat')]
    const counts = [0, 4, 8, 12].map((start) => hats.slice(start, start + 4).replaceAll('0', '').length)
    return tip.replace('{counts}', new Intl.ListFormat('en').format(counts.map(String)))
  }
  if (id === 'trap') return tip.replace('{snare}', hitSteps(t, beat, 'snare'))
  return tip.replace('{swing}', String(beat.swing))
}
export function patternLesson(t: Copy, index: number) {
  const beat = presets[index]
  return t.patternLesson
    .replace('{kit}', kits[beat.kit])
    .replace('{bpm}', String(beat.bpm))
    .replace('{swing}', String(beat.swing))
    .replace('{kick}', hitSteps(t, beat, 'kick'))
    .replace('{snare}', hitSteps(t, beat, 'snare'))
}
export function patternLength(t: Copy, index: number) {
  const { bpm } = presets[index]
  return t.patternLength.replace('{bpm}', String(bpm)).replace('{seconds}', (240 / bpm).toFixed(2))
}
export function description(t: Copy, slug: string) {
  const tool = toolFor(slug)
  if (tool) return tools[tool].answer
  const i = patterns.indexOf(slug)
  if (i >= 0) return styles[i][2] + ' · ' + presets[i].bpm + ' BPM. ' + patternTip(t, i)
  return (
    (
      {
        pricing: pricingSummary,
        terms: t.rules,
        privacy: t.policy,
        contact: t.contactTip,
        about: t.aboutDesc,
      } as Record<string, string>
    )[slug] || t.desc
  )
}
export function metadata(slug: string): Metadata {
  const i = patterns.indexOf(slug)
  const tool = toolFor(slug)
  const name = tool ? tools[tool].title : slug === 'beats/lofi' ? t.lofiTitle : heading(t, slug)
  const title = name + (i >= 0 ? ' · ' + presets[i].bpm + ' BPM' : '') + ' | beatmaker'
  const url = origin + pathFor(slug)
  const desc = description(t, slug)
  const image = origin + '/social/' + styles[Math.max(0, i)][0] + '.jpg'
  return {
    title,
    description: desc,
    robots: { index: !preview && indexed.includes(slug), follow: !preview },
    alternates: { canonical: url },
    openGraph: {
      title,
      description: desc,
      type: 'website',
      url,
      siteName: 'beatmaker',
      locale: 'en_US',
      images: [{ url: image, width: 1200, height: 630, alt: title }],
    },
    twitter: { card: 'summary_large_image', title, description: desc, images: [image] },
    manifest: '/site.webmanifest',
  }
}

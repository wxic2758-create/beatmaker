import { styles, presets } from './beat'
import t from '@/i18n/en.json'
import { pathFor, type Copy } from './locales'
import type { Metadata } from 'next'
export const origin = (process.env.NEXT_PUBLIC_SITE_URL || 'https://freebeatstudio.com').replace(/\/$/, '')
export const preview = /preview|localhost|workers\.dev/.test(origin)
export const info = ['about', 'contact', 'pricing', 'privacy', 'terms'] as const
export type Info = (typeof info)[number]
export const patterns = styles.map(([slug]) => 'beats/' + slug)
export const slugs = ['', ...patterns, ...info]
export const indexed = ['', ...patterns, 'about', 'pricing']
export function heading(t: Copy, slug: string) {
  const i = patterns.indexOf(slug)
  return i >= 0 ? t.styleTitle.replace('{style}', styles[i][1]) : slug ? t[slug as Info] : t.seo
}
export function patternTip(t: Copy, index: number) {
  return t[`${styles[index][0]}Tip` as const]
}
export function description(t: Copy, slug: string) {
  const i = patterns.indexOf(slug)
  if (i >= 0) return styles[i][2] + ' · ' + presets[i].bpm + ' BPM. ' + patternTip(t, i)
  return (
    (
      {
        pricing: t.cost,
        terms: t.rules,
        privacy: t.policy,
        contact: t.contactTip,
        about: t.aboutDesc,
      } as Record<string, string>
    )[slug] || t.desc
  )
}
export function metadata(slug: string): Metadata {
  const title = heading(t, slug) + ' | beatmaker',
    url = origin + pathFor(slug)
  const desc = description(t, slug)
  const image = origin + '/social/' + styles[Math.max(0, patterns.indexOf(slug))][0] + '.jpg'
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

import type { MetadataRoute } from 'next'
import { pathFor } from '@/lib/locales'
import { origin, indexed, preview } from '@/lib/site'
export const dynamic = 'force-static'
export default function sitemap(): MetadataRoute.Sitemap {
  return preview ? [] : indexed.map((slug) => ({ url: origin + pathFor(slug) }))
}

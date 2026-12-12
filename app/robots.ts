import { origin, preview } from '@/lib/site'
export const dynamic = 'force-static'
export default function robots() {
  return {
    rules: preview ? { userAgent: '*', disallow: '/' } : { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: origin + '/sitemap.xml',
  }
}

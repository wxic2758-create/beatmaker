import { notFound } from 'next/navigation'
import { metadata, slugs } from '@/lib/site'

import Page from '@/components/Page'
type Params = { params: Promise<{ path: string[] }> }
export const dynamicParams = false
export function generateStaticParams() {
  return slugs.filter(Boolean).map((slug) => ({ path: slug.split('/') }))
}
export async function generateMetadata({ params }: Params) {
  const slug = (await params).path.join('/')
  if (!slugs.includes(slug)) notFound()
  return metadata(slug)
}
export default async function Inner({ params }: Params) {
  const slug = (await params).path.join('/')
  if (!slugs.includes(slug)) notFound()
  return <Page slug={slug} />
}

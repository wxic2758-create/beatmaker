import type english from '@/i18n/en.json'
export type Copy = typeof english
export type Key = keyof Copy
export function pathFor(slug = '') {
  return slug ? '/' + slug + '/' : '/'
}

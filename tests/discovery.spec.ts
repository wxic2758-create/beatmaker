import { test, expect } from '@playwright/test'
import { presets, styles } from '../lib/beat'
import copy from '../i18n/en.json'

test.use({ javaScriptEnabled: false })
test('static pages expose the same playable patterns, guides and social images to crawlers', async ({
  page,
  request,
}) => {
  const sitemap = await (await request.get('/sitemap.xml')).text()
  const robots = await (await request.get('/robots.txt')).text()
  const index = await (await request.get('/llms.txt')).text()
  const guide = await (await request.get('/llms-full.txt')).text()
  const base = process.env.NEXT_PUBLIC_SITE_URL || 'https://freebeatstudio.com'
  const titles = new Set<string>(),
    descriptions = new Set<string>()
  const paths = ['/', ...styles.map(([slug]) => '/beats/' + slug + '/'), '/about/', '/pricing/']
  expect([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]).sort()).toEqual(
    paths.map((p) => base + p).sort(),
  )
  expect(robots).toContain('Sitemap: ' + base + '/sitemap.xml')
  for (const path of paths) {
    expect((await page.goto(path))?.status()).toBe(200)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', base + path)
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /^index, follow$/)
    await expect(page.locator('h1')).toHaveCount(1)
    const title = await page.title()
    const desc = await page.locator('meta[name="description"]').getAttribute('content')
    expect(title).toBeTruthy()
    expect(desc).toBeTruthy()
    titles.add(title)
    descriptions.add(desc!)
    const graph = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!)[
      '@graph'
    ]
    expect(graph[1].url).toBe(base + path)
    if (path === '/about/' || path === '/pricing/') continue
    expect(graph.find((n: any) => n['@type'] === 'WebApplication')).toMatchObject({
      isAccessibleForFree: true,
      url: base + path,
    })
    await expect(page.locator('.collection a')).toHaveCount(6)
    await expect(page.locator('.guide')).toContainText(copy.shareTip)
    expect(index).toContain(base + path)
    const i = path === '/' ? 0 : paths.indexOf(path) - 1
    const image = await page.locator('meta[property="og:image"]').getAttribute('content')
    expect(image).toBe(base + '/social/' + styles[i][0] + '.jpg')
    expect((await request.get(new URL(image!).pathname)).status()).toBe(200)
    if (path === '/') continue
    const beat = presets[i]
    await expect(page.locator('h1')).toHaveText(beat.name)
    await expect(page.locator('.recipe dl>div')).toHaveCount(6)
    for (const row of beat.grid) expect(guide).toContain(row)
    expect(guide).toContain(base + path)
  }
  expect(titles.size).toBe(paths.length)
  expect(descriptions.size).toBe(paths.length)
  for (const path of ['/privacy/', '/terms/', '/contact/']) {
    expect((await page.goto(path))?.status()).toBe(200)
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  }
})

import { test, expect } from '@playwright/test'
import { instruments, kits, presets, styles } from '../lib/beat'
import copy from '../i18n/en.json'

test.use({ javaScriptEnabled: false })
test('listening exercises still match the hits they ask the player to change', () => {
  const row = (style: (typeof styles)[number][0], drum: (typeof instruments)[number]) =>
    presets[styles.findIndex(([id]) => id === style)].grid[instruments.indexOf(drum)]
  expect(row('lofi', 'kick').slice(6, 8)).toBe('11')
  expect(row('house', 'kick')).toBe('1000100010001000')
  expect(row('house', 'open')).toBe('0010001000100010')
  expect(row('trap', 'snare')).toBe('0000000010000000')
  expect(row('trap', 'hat')[15]).toBe('1')
  expect(row('chill', 'snare').slice(11, 13)).toBe('21')
  expect(row('disco', 'hat')[15]).toBe('0')
  expect(row('rock', 'snare')[15]).toBe('1')
  expect(row('rock', 'kick')[0]).toBe('1')
})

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
    headings = new Set<string>(),
    descriptions = new Set<string>()
  const paths = ['/', ...styles.map(([slug]) => '/beats/' + slug + '/'), '/about/', '/pricing/']
  const extra = ['/drum-pad/', '/soundboard/', '/beat-sequencer/']
  expect([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]).sort()).toEqual(
    [...paths, ...extra].map((p) => base + p).sort(),
  )
  expect(robots).toContain('Sitemap: ' + base + '/sitemap.xml')
  for (const path of paths) {
    expect((await page.goto(path))?.status()).toBe(200)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', base + path)
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /^index, follow$/)
    await expect(page.locator('h1')).toHaveCount(1)
    headings.add((await page.locator('h1').textContent())!)
    const title = await page.title()
    const desc = await page.locator('meta[name="description"]').getAttribute('content')
    expect(title).toBeTruthy()
    expect(desc).toBeTruthy()
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', desc!)
    await expect(page.locator('meta[name="twitter:description"]')).toHaveAttribute('content', desc!)
    titles.add(title)
    descriptions.add(desc!)
    const graph = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!)[
      '@graph'
    ]
    expect(graph[1].url).toBe(base + path)
    expect(graph[1].description).toBe(desc)
    if (path === '/about/' || path === '/pricing/') continue
    expect(graph.find((n: any) => n['@type'] === 'WebApplication')).toMatchObject({
      isAccessibleForFree: true,
      url: base + path,
      description: desc,
    })
    await expect(page.locator('.collection a')).toHaveCount(6)
    await expect(page.locator('.guide')).toContainText(copy.shareTip)
    await expect(page.locator('.guide')).toContainText(copy.generateTip)
    expect(index).toContain(base + path)
    const i = path === '/' ? 0 : paths.indexOf(path) - 1
    const image = await page.locator('meta[property="og:image"]').getAttribute('content')
    expect(image).toBe(base + '/social/' + styles[i][0] + '.jpg')
    expect((await request.get(new URL(image!).pathname)).status()).toBe(200)
    if (path === '/') {
      expect(title).toContain('Free Online Beat Maker')
      await expect(page.locator('.guide')).toContainText(copy.lesson)
      continue
    }
    const beat = presets[i]
    const tip = (await page.locator('.guide > div:first-child > p').textContent())!
    const lesson = (await page.locator('.guide details').first().locator('p').textContent())!
    const section = guide.split('### ')[i + 1]
    expect(section).toContain(base + path)
    expect(section).toContain(tip)
    expect(section).toContain(lesson)
    expect(section).not.toMatch(/\{\w+\}/)
    expect(desc).toContain(tip)
    expect(title).toContain(beat.bpm + ' BPM')
    if (path === '/beats/lofi/') expect(title).toContain('Lo-Fi Beat Maker')
    if (path === '/beats/disco/') expect(tip).toContain('3, 2, 3, and 1')
    if (path === '/beats/trap/') expect(lesson).toContain('snare on step 9.')
    expect(lesson).toContain(kits[beat.kit] + ' Kit')
    expect(lesson).toContain(beat.bpm + ' BPM')
    expect(lesson).toContain(beat.swing + '%')
    await expect(page.locator('h1')).toContainText(beat.name)
    await expect(page.locator('.recipe dd')).toHaveText(
      beat.grid.map((row) =>
        [...row]
          .flatMap((hit, j) => (hit === '0' ? [] : [String(j + 1) + (hit === '2' ? '°' : '')]))
          .join(' · '),
      ),
    )
    for (const [r, id] of instruments.entries()) expect(section).toContain(copy[id] + ' ' + beat.grid[r])
  }
  expect(titles.size).toBe(paths.length)
  expect(headings.size).toBe(paths.length)
  expect(descriptions.size).toBe(paths.length)
  for (const path of extra) {
    expect((await page.goto(path))?.status()).toBe(200)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', base + path)
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /^index, follow$/)
    await expect(page.locator('h1')).toHaveCount(1)
    await expect(page.locator('.tool-walkthrough li')).toHaveCount(3)
    await expect(page.locator('.guide details')).toHaveCount(4)
    const nodes = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!)[
      '@graph'
    ]
    expect(nodes.find((n: any) => n['@type'] === 'FAQPage').mainEntity).toHaveLength(4)
    expect(nodes.find((n: any) => n['@type'] === 'WebApplication').url).toBe(base + path)
    expect(guide).toContain(base + path)
    expect(index).toContain(base + path)
    headings.add((await page.locator('h1').textContent())!)
    titles.add(await page.title())
    descriptions.add((await page.locator('meta[name="description"]').getAttribute('content'))!)
  }
  for (const values of [titles, descriptions, headings]) expect(values.size).toBe(paths.length + extra.length)
  for (const path of ['/privacy/', '/terms/', '/contact/']) {
    expect((await page.goto(path))?.status()).toBe(200)
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  }
})

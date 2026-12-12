import { test, expect, type Page } from '@playwright/test'
import { pack, presets } from '../lib/beat'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).last()
const pad = (p: Page) => p.locator('[data-track="0"][data-step="2"]')
const ready = (p: Page) => p.locator('html[data-ready]').waitFor()

test('an unsaved beat survives clearing, undo, redo, reload and subsequent edits', async ({ page }) => {
  await page.goto('/')
  await ready(page)
  await pad(page).click()
  await button(page, 'Mute · Snare').click()
  await button(page, 'Clear').click()
  await expect(button(page, 'Restore beat')).toBeVisible()
  await button(page, 'Undo').click()
  await expect(pad(page)).toHaveAttribute('data-value', '1')
  await button(page, 'Redo').click()
  await page.reload()
  await ready(page)
  await expect(page.locator('.pad[aria-pressed=true]')).toHaveCount(0)
  await button(page, 'Restore beat').click()
  await expect(pad(page)).toHaveAttribute('data-value', '1')
  await expect(button(page, 'Mute · Snare')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Clear').click()
  await page.locator('[data-track="1"][data-step="2"]').click()
  await expect(button(page, 'Restore beat')).toHaveCount(0)
  await button(page, 'My beats').click()
  await expect(page.locator('.saved-row')).toHaveCount(2)
  await page.locator('.saved-row').last().locator('button').first().click()
  await expect(pad(page)).toHaveAttribute('data-value', '1')
})

test('drawing across a cleared beat never moves the pads or paints the next drum', async ({ page }) => {
  await page.goto('/')
  await ready(page)
  await button(page, 'Clear').click()
  await expect(button(page, 'Restore beat')).toBeVisible()
  const start = (await pad(page).boundingBox())!
  const end = (await page.locator('[data-track="0"][data-step="6"]').boundingBox())!
  await page.mouse.move(start.x + 10, start.y + 12)
  await page.mouse.down()
  await page.mouse.move(end.x + 10, start.y + 12, { steps: 4 })
  await page.mouse.up()
  await expect(page.locator('[data-track="0"][aria-pressed=true]')).toHaveCount(5)
  await expect(page.locator('[data-track="1"][aria-pressed=true]')).toHaveCount(0)
  await button(page, 'Undo').click()
  await expect(button(page, 'Restore beat')).toBeVisible()
})

test('backup failure leaves the current beat intact until the user explicitly accepts', async ({ page }) => {
  await page.goto('/')
  await ready(page)
  await pad(page).click()
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new Error('quota exceeded')
    }
  })
  await button(page, 'Clear').click()
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Clear without a backup?')
  await button(page, 'Cancel').click()
  await expect(pad(page)).toHaveAttribute('data-value', '1')
  await button(page, 'Clear').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(pad(page)).toHaveAttribute('data-value', '0')
  await button(page, 'Undo').click()
  await expect(pad(page)).toHaveAttribute('data-value', '1')
})

test('first visit tips follow real actions, support dismissal and give way to gesture help', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  const hint = page.locator('.guidance')
  await expect(hint).toContainText('Press Play')
  await button(page, 'Play').click()
  await expect(hint).toContainText('Tap a pad')
  await pad(page).click()
  await expect(hint).toContainText('Save your beat')
  await button(page, 'Save beat').click()
  await expect(hint).toHaveCount(0)
  await page.reload()
  await ready(page)
  await expect(hint).toHaveCount(0)
  await expect(button(page, 'Shortcuts')).toBeHidden()
  await button(page, 'Gestures').click()
  await expect(page.getByRole('dialog')).toContainText('Drag across a row')
  await expect(page.getByRole('dialog')).toContainText('Press and hold')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await button(page, 'Dismiss tips').click()
  await page.reload()
  await ready(page)
  await expect(hint).toHaveCount(0)
})

test('the library defers offscreen art and only fetches thumbnails', async ({ page }) => {
  const requests = new Set<string>()
  page.on('request', (r) => {
    if (r.url().includes('/covers/')) requests.add(new URL(r.url()).pathname)
  })
  await page.setViewportSize({ width: 390, height: 700 })
  await page.goto('/')
  await ready(page)
  await expect
    .poll(() => page.locator('.hero img').evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0)
  expect([...requests]).toHaveLength(1)
  await page.locator('.collection').scrollIntoViewIfNeeded()
  await expect
    .poll(() =>
      page
        .locator('.collection img')
        .evaluateAll((imgs) => imgs.filter((e) => (e as HTMLImageElement).naturalWidth > 0).length),
    )
    .toBe(6)
  expect([...requests].filter((path) => !path.includes('/thumb/') && path !== '/covers/lofi.webp')).toEqual(
    [],
  )
})

test('daily actions distinguish first visit, draft load, next-day edits and opening a reply', async ({
  page,
  request,
  baseURL,
}) => {
  // Exercise the production hostname with local assets. All counter requests are intercepted.
  test.skip(!baseURL?.startsWith('http://127.0.0.1') && !baseURL?.startsWith('http://localhost'))
  const origin = 'https://freebeatstudio.com'
  const events: string[] = []
  await page.route(origin + '/**', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/count') {
      events.push(route.request().postData()!)
      return route.fulfill({ status: 204 })
    }
    await route.fulfill({ response: await request.get(url.pathname + url.search) })
  })
  await page.clock.setFixedTime(new Date('2026-12-10T12:00:00Z'))
  await page.goto(origin)
  await ready(page)
  await pad(page).click()
  await expect.poll(() => [...events].sort()).toEqual(['edit', 'first_edit', 'first_visit', 'visit'])
  await page.reload()
  await ready(page)
  await pad(page).click()
  await expect.poll(() => events.length).toBe(5)
  expect(events.at(-1)).toBe('draft_loaded')
  events.length = 0
  await page.clock.setFixedTime(new Date('2026-12-11T12:00:00Z'))
  await page.reload()
  await ready(page)
  await expect.poll(() => [...events].sort()).toEqual(['draft_loaded', 'next_day_visit', 'visit'])
  await pad(page).click()
  await expect
    .poll(() => [...events].sort())
    .toEqual(['draft_loaded', 'edit', 'next_day_edit', 'next_day_visit', 'visit'])
  const link = pack({ beat: { ...presets[0], generation: 1 }, note: 'A private message' })
  await page.goto(origin + '/' + link)
  await expect(page.getByRole('blockquote')).toHaveText('A private message')
  await expect.poll(() => events.slice(-2).sort()).toEqual(['open', 'reply_open'])
  await button(page, 'Remix this beat').click()
  await pad(page).click()
  await expect.poll(() => events.slice(-2).sort()).toEqual(['remix', 'remix_edit'])
  events.length = 0
  await page.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { get: () => '1' }))
  await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'))
  await page.reload()
  await ready(page)
  await pad(page).click()
  expect(events).toHaveLength(0)
})

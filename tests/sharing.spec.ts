import { test, expect, type Page } from '@playwright/test'
import jsQR from 'jsqr'
import sharp from 'sharp'
import { unpack } from '../lib/beat'
import copy from '../i18n/en.json'

const openShare = (page: Page) => page.locator('header').getByRole('button', { name: 'Share' }).click()
const link = (page: Page) => page.getByLabel('Link', { exact: true }).inputValue()
const close = (page: Page) => page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.locator('html[data-ready]').waitFor()
})

test('a multiline note survives reopening and changing artwork but stays with its beat', async ({ page }) => {
  const text = 'Try a softer kick.\nYour turn 🎧'
  const note = page.getByLabel('Add a note')
  await openShare(page)
  await note.fill(text)
  await close(page)
  await openShare(page)
  await expect(note).toHaveValue(text)
  await close(page)
  await page.getByRole('button', { name: 'Cover art' }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Pink Tide/ })
    .click()
  await openShare(page)
  const url = new URL(await link(page))
  expect(url.pathname).toBe('/beats/lofi/')
  expect(unpack(url.hash)).toMatchObject({ note: text, beat: { style: 0, cover: 4 } })
  await close(page)
  await page.getByRole('button', { name: 'Presets', exact: true }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Neon Rush/ })
    .click()
  await openShare(page)
  await expect(note).toHaveValue('')
  expect(unpack(new URL(await link(page)).hash)?.note).toBe('')
})

test('dense QR codes round-trip from the complete PNG and silent tracks stay dim', async ({ page }) => {
  const sample =
    '今晚做了一段新的鼓点，听起来特别适合下雨天。你来改一下试试，看看能不能加入一点你喜欢的爵士风格？等你发回来！'
  await openShare(page)
  for (const note of [sample, sample.repeat(2)]) {
    if (note !== sample) {
      await close(page)
      await page.getByRole('button', { name: 'Mixer', exact: true }).click()
      await page.getByRole('slider', { name: 'Volume · Kick' }).fill('0')
      await close(page)
      await openShare(page)
      await expect(page.locator('dialog .mini-grid g').first()).toHaveAttribute('opacity', '0.28')
    }
    await page.getByLabel('Add a note').fill(note)
    const url = await link(page)
    const pending = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Save card' }).click()
    const png = await (await pending).path()
    const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    expect(info).toMatchObject({ width: 1080, height: 1350 })
    expect(jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data).toBe(url)
    // The blue channel at the first kick distinguishes a lit pad from a dimmed one.
    const kick = data[(653 * info.width + 91) * 4 + 2]
    expect(kick > 200).toBe(note === sample)
  }
})

test('an unreadable card is not downloaded and the link stays usable', async ({ page }) => {
  await openShare(page)
  await page.evaluate(() => {
    const read = CanvasRenderingContext2D.prototype.getImageData
    CanvasRenderingContext2D.prototype.getImageData = function (...args: Parameters<typeof read>) {
      const pixels = read.apply(this, args)
      if (this.canvas.width === 1080 && this.canvas.height === 1350) pixels.data.fill(0)
      return pixels
    }
  })
  let downloaded = false
  page.on('download', () => {
    downloaded = true
  })
  await page.getByRole('button', { name: 'Save card' }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveText(copy.cardError)
  expect(downloaded).toBe(false)
  await expect(page.getByRole('button', { name: 'Copy link' })).toBeEnabled()
  expect(unpack(new URL(await link(page)).hash)).not.toBeNull()
})

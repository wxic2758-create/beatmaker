import { test, expect, type Page } from '@playwright/test'
import { unzipSync } from 'fflate'
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'
import jsQR from 'jsqr'
import AxeBuilder from '@axe-core/playwright'
import { presets, unpack, pack, validBeat } from '../lib/beat'
import { render, synth } from '../lib/drum-audio'
const pad = (p: Page, r: number, i: number) => p.locator(`[data-track="${r}"][data-step="${i}"]`)
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).last()
const open = async (p: Page, href = '/') => {
  await p.goto(href)
  await p.waitForFunction(() => !!document.querySelector('[data-ready]'))
}
async function download(p: Page, name: string) {
  const wait = p.waitForEvent('download')
  await p
    .getByRole('button', { name: new RegExp(name) })
    .last()
    .click()
  const file = await wait
  if (process.env.CAPTURE) await file.saveAs('.cache/' + file.suggestedFilename())
  return await readFile(await file.path())
}
test('pattern integrity, seam and link boundaries', () => {
  for (const b of presets) {
    expect(validBeat(b)).toBe(true)
    const letter = { beat: b, note: '测试 🎧 يلا' }
    expect(unpack(pack(letter))).toEqual(letter)
    expect(unpack(pack({ ...letter, beat: { ...b, bpm: 241 } }))).toBe(null)
  }
  expect(unpack('#beat=1.??')).toBe(null)
  const rate = 44100
  const b = { ...presets[2], grid: ['0000000000000001', ...Array(5).fill('0000000000000000')], bpm: 240 }
  const { mix } = render(b, rate, synth(b.kit, rate))
  expect(mix.length).toBe(rate)
  expect(mix.slice(0, 100).some((v) => Math.abs(v) > 0.01)).toBe(true)
})
test('initial play, live edits, history, tempo, saved snapshots', async ({ page: p }) => {
  await open(p)
  await button(p, 'Play').click()
  await expect(p.locator('.pad.lit').first()).toBeVisible()
  await pad(p, 0, 2).click()
  await expect(pad(p, 0, 2)).toHaveAttribute('data-value', '1')
  await expect(button(p, 'Stop')).toBeVisible()
  await button(p, 'Undo').click()
  await expect(pad(p, 0, 2)).toHaveAttribute('data-value', '0')
  await button(p, 'Redo').click()
  await button(p, 'Stop').click()
  await pad(p, 0, 3).click({ modifiers: ['Shift'] })
  await expect(pad(p, 0, 3)).toHaveAttribute('data-value', '2')
  await p.getByLabel('Tempo', { exact: true }).fill('123')
  await p.getByLabel('Tempo', { exact: true }).blur()
  await button(p, 'Save beat').click()
  await button(p, 'Clear').click()
  await button(p, 'Play').click()
  await expect(p.getByText(/Add a hit on/)).toBeVisible()
  await button(p, 'My beats').click()
  await p.locator('.saved-row').last().locator('button').first().click()
  await p.reload()
  await expect(pad(p, 0, 3)).toHaveAttribute('data-value', '2')
  await expect(p.getByLabel('Tempo', { exact: true })).toHaveValue('123')
})
test('pointer painting, keyboard and acoustic kit', async ({ page: p }) => {
  await open(p)
  const from = (await pad(p, 0, 2).boundingBox())!,
    to = (await pad(p, 0, 6).boundingBox())!
  await p.mouse.move(from.x + 10, from.y + 10)
  await p.mouse.down()
  await p.mouse.move(to.x + 10, to.y + 10, { steps: 3 })
  await p.mouse.up()
  await expect(p.locator('[data-track="0"][data-value="1"]')).toHaveCount(9)
  await button(p, 'Undo').click()
  await expect(p.locator('[data-track="0"][data-value="1"]')).toHaveCount(4)
  await pad(p, 0, 1).focus()
  await p.keyboard.press('ArrowDown')
  await expect(pad(p, 1, 1)).toBeFocused()
  await p.keyboard.press('Enter')
  await expect(pad(p, 1, 1)).toHaveAttribute('data-value', '1')
  await p.locator('.kit>button').click()
  await button(p, 'Acoustic Kit').click()
  await button(p, 'Play').click()
  await expect(p.locator('.pad.lit').first()).toBeVisible()
  await button(p, 'Mixer').click()
  await button(p, 'Solo · Kick').click()
  await expect(p.locator('.muted')).toHaveCount(5)
  await button(p, 'Solo · Kick').click()
  await expect(p.locator('.muted')).toHaveCount(0)
})
test('actual audio files and sum of WAV stems plus MIDI', async ({ page: p }) => {
  await open(p)
  await button(p, 'Export').click()
  const mix = await download(p, 'Full mix')
  const zip = await download(p, 'Separate tracks')
  const midi = await download(p, 'Drum pattern')
  expect(mix.toString('ascii', 0, 4)).toBe('RIFF')
  const rate = mix.readUInt32LE(24)
  expect(mix.length).toBe(Math.round((240 * rate) / 92) * 2 + 44)
  const tracks = Object.values(unzipSync(zip)).map((file) => Buffer.from(file))
  expect(tracks.length).toBe(6)
  expect(tracks.every((f) => f.length === mix.length)).toBe(true)
  let peak = 0,
    diff = 0
  for (let i = 44; i < mix.length; i += 2) {
    const sample = mix.readInt16LE(i)
    peak = Math.max(peak, Math.abs(sample))
    diff = Math.max(diff, Math.abs(sample - tracks.reduce((sum, t) => sum + t.readInt16LE(i), 0)))
  }
  expect(peak).toBeGreaterThan(10000)
  expect(diff).toBeLessThanOrEqual(3)
  expect(midi.toString('ascii', 0, 4)).toBe('MThd')
  expect(midi.readInt32BE(18)).toBe(midi.length - 22)
})
test('QR code, note, remix and original draft protection', async ({ page: p, browser }) => {
  await open(p)
  await button(p, 'Rename').click()
  await p.getByLabel('Beat name').fill('Our song 🌇')
  await button(p, 'Done').click()
  await button(p, 'Share').click()
  const note = '给你做的这段节奏。💜'
  await p.getByLabel('Add a note').fill(note)
  const link = await p.getByLabel('Link', { exact: true }).inputValue()
  const png = await download(p, 'Save card')
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  expect(jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data).toBe(link)
  const second = await browser.newPage()
  await second.goto(new URL(link).origin)
  await second.waitForFunction(() => !!document.querySelector('[data-ready]'))
  await pad(second, 1, 2).click()
  await second.goto(link)
  await expect(second.getByText(note)).toBeVisible()
  await second.locator('dialog').getByRole('button', { name: 'Play' }).click()
  await button(second, 'Remix this beat').click()
  await expect(second.locator('h1')).toContainText('Our song 🌇')
  await pad(second, 0, 2).click()
  await button(second, 'Original').click()
  await expect(pad(second, 0, 2)).toHaveAttribute('data-value', '0')
  await button(second, 'My remix').click()
  await expect(pad(second, 0, 2)).toHaveAttribute('data-value', '1')
  await button(second, 'Send a remix').click()
  const reply = unpack(new URL(await second.getByLabel('Link', { exact: true }).inputValue()).hash)!
  expect(reply.beat.generation).toBe(1)
  expect(reply.note).toBe('')
  await button(second, 'Close').click()
  await button(second, 'My beats').click()
  await expect(second.locator('.saved-row')).toHaveCount(2)
  await second.close()
})
test('small screen taps and mobile page switching', async ({ browser, baseURL }) => {
  const p = await browser.newPage({
    viewport: { width: 375, height: 820 },
    isMobile: true,
    hasTouch: true,
    baseURL,
  })
  await open(p)
  await pad(p, 0, 2).tap()
  await expect(pad(p, 0, 2)).toHaveAttribute('data-value', '1')
  await p.locator('.step-tabs button').last().tap()
  await pad(p, 0, 9).tap()
  await expect(pad(p, 0, 9)).toHaveAttribute('data-value', '1')
  await expect(pad(p, 0, 1)).toBeHidden()
  await p.close()
})
test('accessibility of studio and share dialog', async ({ page: p }) => {
  await open(p)
  for (const state of ['studio', 'share']) {
    if (state === 'share') await button(p, 'Share').click()
    const { violations } = await new AxeBuilder({ page: p })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(violations.map((v) => [v.id, v.nodes[0]?.html.slice(0, 220), v.nodes[0]?.failureSummary])).toEqual(
      [],
    )
  }
})
test('preview a dedication, protect the original, then save and reopen the remix', async ({ page: p }) => {
  await open(p, '/beats/house/')
  await button(p, 'Share').click()
  const dialog = p.locator('dialog')
  await dialog.getByRole('button', { name: 'Play' }).click()
  await expect(dialog.locator('.mini-grid>rect')).toBeVisible()
  await dialog.getByRole('button', { name: 'Stop' }).click()
  await button(p, 'Your turn').click()
  const link = await p.getByLabel('Link', { exact: true }).inputValue()
  expect(new URL(link).pathname).toBe('/beats/house/')
  const gift = unpack(new URL(link).hash)!
  expect(gift.note).toContain('send it back')
  await p.goto(link)
  await expect(p.getByRole('blockquote')).toHaveText(gift.note)
  await button(p, 'Remix this beat').click()
  await pad(p, 0, 2).click()
  await p.getByLabel('Tempo', { exact: true }).fill('140')
  await p.getByLabel('Tempo', { exact: true }).blur()
  await button(p, 'Original').click()
  await expect(pad(p, 0, 2)).toBeDisabled()
  await expect(p.getByLabel('Tempo', { exact: true })).toHaveValue('124')
  await button(p, 'My remix').click()
  await expect(p.getByLabel('Tempo', { exact: true })).toHaveValue('140')
  await expect(pad(p, 0, 2)).toHaveAttribute('data-value', '1')
  await button(p, 'Save beat').click()
  await button(p, 'Clear').click()
  await button(p, 'My beats').click()
  await p.locator('.saved-row').last().locator('button').first().click()
  await p.reload()
  await expect(button(p, 'Original')).toBeVisible()
  await button(p, 'Send a remix').click()
  const reply = unpack(new URL(await p.getByLabel('Link', { exact: true }).inputValue()).hash)!
  expect(reply.note).toBe('')
  expect(reply.beat.generation).toBe(1)
  expect(reply.beat.bpm).toBe(140)
  expect(reply.beat.grid[0][1]).toBe('1')
  expect(unpack(new URL(link).hash)).toEqual(gift)
})
test('a pattern page preserves work on another beat and supports reset with undo', async ({ page: p }) => {
  await open(p)
  await pad(p, 0, 2).click()
  await p.locator('.collection a[href="/beats/trap/"]').click()
  await p.waitForFunction(() => !!document.querySelector('[data-ready]'))
  await expect(p.getByRole('heading', { level: 1 })).toContainText('Neon Rush')
  await pad(p, 1, 2).click()
  await p.reload()
  await expect(pad(p, 1, 2)).toHaveAttribute('data-value', '1')
  await p.getByRole('button', { name: /Try this pattern/ }).click()
  await expect(pad(p, 1, 2)).toHaveAttribute('data-value', '0')
  await expect(p.locator('.pad.lit').first()).toBeVisible()
  await button(p, 'Undo').click()
  await expect(pad(p, 1, 2)).toHaveAttribute('data-value', '1')
  await button(p, 'My beats').click()
  await p.locator('.saved-row').filter({ hasText: 'Midnight Drift' }).locator('button').first().click()
  await expect(pad(p, 0, 2)).toHaveAttribute('data-value', '1')
})
test('a broken link and disabled storage still allow making and sharing beats', async ({ page: p }) => {
  await p.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('Storage blocked')
      },
    }),
  )
  await open(p, '/#beat=1.invalid')
  await expect(p.getByText(/link is incomplete/)).toBeVisible()
  await pad(p, 0, 2).click()
  await expect(p.getByText(/Storage unavailable/)).toBeVisible()
  await button(p, 'Share').click()
  const url = await p.getByLabel('Link', { exact: true }).inputValue()
  expect(unpack(new URL(url).hash)?.beat.grid[0][1]).toBe('1')
})
test('solo is temporary and a silent draft with notes survives a remix', async ({ page: p }) => {
  await open(p)
  await button(p, 'Mute · Snare').click()
  await button(p, 'Mixer').click()
  await button(p, 'Solo · Kick').click()
  await p.locator('dialog').getByRole('button', { name: 'Play' }).click()
  await expect(p.locator('.pad.lit').first()).toBeVisible()
  await expect(p.locator('.muted')).toHaveCount(5)
  await button(p, 'Close').click()
  await expect(p.locator('.muted')).toHaveCount(1)
  await button(p, 'Mixer').click()
  await button(p, 'Solo · Hi-hat').click()
  await p.reload()
  await expect(p.locator('.muted')).toHaveCount(1)
  await expect(button(p, 'Mute · Snare')).toHaveAttribute('aria-pressed', 'true')
  for (const instrument of ['Kick', 'Hi-hat', 'Open hat', 'Clap', 'Percussion'])
    await button(p, 'Mute · ' + instrument).click()
  await p.goto('/' + pack({ beat: presets[4], note: 'Hey' }))
  await button(p, 'Remix this beat').click()
  await p.reload()
  await button(p, 'My beats').click()
  await p.locator('.saved-row').filter({ hasText: 'Midnight Drift' }).locator('button').first().click()
  await expect(p.locator('.muted')).toHaveCount(6)
  await expect(pad(p, 0, 1)).toHaveAttribute('data-value', '1')
})

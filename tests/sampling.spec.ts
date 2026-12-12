import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import { wav, midi, render, synth } from '../lib/drum-audio'
import { pack, unpack, presets, validBeat, silence, type Beat } from '../lib/beat'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).last()
const open = async (p: Page, path: string) => {
  await p.goto(path)
  await p.waitForSelector('html[data-ready]')
}
const tone = (seconds = 0.22) =>
  Buffer.from(
    wav(
      Float32Array.from({ length: Math.ceil(44100 * seconds) }, (_, i) => Math.sin((2 * Math.PI * i) / 100)),
      44100,
    ),
  )
async function load(p: Page, buffer = tone(), name = 'private-client-name.wav', track = 'Kick') {
  const options = button(p, 'Load & loop')
  if ((await options.getAttribute('aria-expanded')) === 'false') await options.click()
  const picking = p.waitForEvent('filechooser')
  await button(p, 'Load ' + track).click()
  await (
    await picking
  ).setFiles({ name, mimeType: name.endsWith('.mp3') ? 'audio/mpeg' : 'audio/wav', buffer })
}
async function download(p: Page, format: string) {
  const event = p.waitForEvent('download')
  await p
    .getByRole('dialog')
    .getByRole('button', { name: new RegExp(format) })
    .click()
  return readFile(await (await event).path())
}
const legacy =
  '#beat=1.WyJNaWRuaWdodCBEcmlmdCIsMCwwLDAsOTIsMTgsImJlbW9yLjNzcGkuOWx6bmMuNTJhLjNzcGkuYmVtbCIsWzg1LDg1LDg1LDg1LDg1LDg1XSwwLDAsIkkgc3RhcnRlZCB0aGUgYmVhdC4gQ2hhbmdlIGEgZmV3IGhpdHMgYW5kIHNlbmQgaXQgYmFjaz8iXQ'
test('existing one-bar links and saved beats load without migration', async ({ page: p }) => {
  const letter = unpack(legacy)!
  expect(pack(letter)).toBe(legacy)
  await p.addInitScript(
    (beat) => localStorage.setItem('bm.beats.1', JSON.stringify([{ beat, time: 10001 }])),
    letter.beat,
  )
  await open(p, '/beats/lofi/' + legacy)
  await expect(p.getByRole('blockquote')).toContainText('send it back')
  await button(p, 'Close').click()
  await button(p, 'My beats').click()
  await p.locator('.saved-row button').first().click()
  await expect(p.locator('[data-track="0"][data-step="2"]')).toHaveAttribute('data-value', '1')
})
test('local clips survive reload, play, loop, stop and export without leaking audio or names', async ({
  page: p,
}) => {
  const sent: string[] = []
  p.on('request', (r) => {
    if (r.method() !== 'GET' || r.url().includes('private-client-name')) sent.push(r.url())
  })
  await open(p, '/soundboard/')
  await load(p)
  await expect(p.locator('.sound-key').first()).toContainText('0.22 s')
  await button(p, 'Loop Kick').click()
  await button(p, 'Load & loop').click()
  await expect(p.locator('.loop-indicator')).toBeVisible()
  await expect(button(p, 'Load Kick')).toBeHidden()
  await p.keyboard.press('1')
  await expect(p.locator('.sound-key').first()).toHaveClass(/sounding/)
  await button(p, 'Stop all').click()
  await expect(p.locator('.sound-key.sounding')).toHaveCount(0)
  await button(p, 'Save beat').click()
  await p.reload()
  await expect(p.locator('.sound-key').first()).toContainText('0.22 s')
  await button(p, 'Share').click()
  await expect(p.locator('dialog')).toContainText('Private samples stay here')
  const url = await p.getByLabel('Link', { exact: true }).inputValue()
  expect(unpack(new URL(url).hash)?.beat).toEqual(presets[0])
  const raw = Buffer.from(new URL(url).hash.slice(8), 'base64url').toString()
  expect(raw).not.toMatch(/private-client|[a-z0-9-]{36}/)
  await button(p, 'Close').click()
  await button(p, 'Export').click()
  const zip = unzipSync(await download(p, 'Separate tracks'))
  const kick = Buffer.from(Object.entries(zip).find(([name]) => name.includes('kick'))![1])
  let crossings = 0
  for (let i = 48; i < 44 + Math.round(kick.readUInt32LE(24) * 0.2) * 2; i += 2) {
    if (kick.readInt16LE(i - 2) <= 0 && kick.readInt16LE(i) > 0) crossings++
  }
  expect(crossings).toBeGreaterThanOrEqual(87)
  expect(crossings).toBeLessThanOrEqual(89)
  expect(sent).toEqual([])
  await button(p, 'Close').click()
  await p.getByRole('link', { name: 'Drum pad', exact: true }).click()
  await expect(p.locator('.sound-key').first()).toContainText('0.22 s')
})
test('invalid, empty, silent and long uploads are rejected without replacing existing sounds', async ({
  page: p,
}) => {
  await open(p, '/soundboard/')
  await load(p, await readFile('tests/fixtures/sine.mp3'), 'music.mp3')
  await expect(p.locator('.sound-key').first()).toContainText('Local')
  for (const [data, reason] of [
    [Buffer.alloc(0), 'non-empty'],
    [Buffer.from('bad'), 'decode'],
    [Buffer.from(wav(new Float32Array(4410), 44100)), 'silent'],
    [tone(10.1), 'longer than'],
  ] as const) {
    await load(p, data)
    await expect(p.locator('.pad-station [role=alert]')).toContainText(reason)
  }
  await p.reload()
  await expect(p.locator('.sound-key').first()).toContainText('Local')
})
test('storage refusal rolls back the new audio instead of claiming it was saved', async ({ page: p }) => {
  await open(p, '/soundboard/')
  await p.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw Error('quota')
    }
  })
  await load(p)
  await expect(p.locator('.pad-station [role=alert]')).toContainText('could not be saved')
  await expect(p.locator('.sound-key').first()).not.toContainText('Local')
  expect(
    await p.evaluate(
      () =>
        new Promise((resolve) => {
          const req = indexedDB.open('beatmaker.audio')
          req.onsuccess = () => {
            const count = req.result.transaction('sounds').objectStore('sounds').count()
            count.onsuccess = () => resolve(count.result)
          }
        }),
    ),
  ).toBe(0)
})
test('deleting a local clip invalidates other tabs and muting its track allows playback', async ({
  page: p,
  context,
}) => {
  await open(p, '/soundboard/')
  await load(p)
  await expect(p.locator('.sound-key').first()).toContainText('Local')
  const other = await context.newPage()
  await open(other, '/soundboard/')
  await expect(other.locator('.sound-key').first()).toContainText('0.22 s')
  await button(other, 'Play').click()
  await expect(other.locator('.pad.lit').first()).toBeVisible()
  await button(p, 'Delete local Kick').click()
  await button(p, 'Delete sound').click()
  await expect(other.locator('.sound-key').first()).toContainText('Missing')
  await button(other, 'Mute · Kick').click()
  await button(other, 'Play').click()
  await expect(other.locator('.pad.lit').first()).toBeVisible()
  await button(other, 'Export').click()
  expect((await download(other, 'Full mix')).toString('ascii', 0, 4)).toBe('RIFF')
})
test('mobile swipe does not record, keyboard, taps and pointer overdub into one pattern', async ({
  browser,
  baseURL,
}) => {
  const p = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    baseURL,
  })
  await open(p, '/drum-pad/')
  await button(p, 'Clear').tap()
  await button(p, 'Record hits').tap()
  await expect(p.locator('.pad.lit').first()).toBeVisible()
  const key = p.locator('.sound-key').first()
  for (const [ev, y] of [
    ['down', 500],
    ['move', 410],
    ['up', 408],
  ] as const)
    await key.dispatchEvent('pointer' + ev, {
      pointerType: 'touch',
      pointerId: 33,
      clientX: 60,
      clientY: y,
      button: 0,
    })
  await expect(p.locator('.pad[aria-pressed=true]')).toHaveCount(0)
  await key.tap()
  await p.locator('.sound-key').nth(1).click()
  await p.keyboard.press('Shift+3')
  await button(p, 'Finish').tap()
  for (const i of [0, 1, 2])
    await expect(p.locator('[data-track="' + i + '"][aria-pressed=true]')).toHaveCount(1)
  await expect(p.locator('[data-track="2"][data-value="2"]')).toHaveCount(1)
  await p.reload()
  await expect(p.locator('.pad[aria-pressed=true]')).toHaveCount(3)
  await p.close()
})
test('four bars survive save, link and playback with WAV, ZIP and MIDI exports', async ({ page: p }) => {
  await open(p, '/beat-sequencer/')
  const step = p.locator('[data-track="0"][data-step="2"]')
  await button(p, 'Arrange').click()
  await button(p, 'Add bar A').click()
  await button(p, 'Duplicate').click()
  await step.click()
  await button(p, 'Add bar B').click()
  await button(p, 'Pattern A').click()
  await expect(step).toHaveAttribute('data-value', '0')
  await button(p, 'Add bar A').click()
  await button(p, 'Move bar left').click()
  await button(p, 'Move bar right').click()
  await button(p, 'Song').click()
  await button(p, 'Save beat').click()
  await p.reload()
  await expect(button(p, 'Song 4 bars')).toHaveAttribute('aria-pressed', 'true')
  await button(p, 'Arrange').click()
  await expect(button(p, 'Song')).toHaveAttribute('aria-pressed', 'true')
  await button(p, 'Play').click()
  await expect(p.locator('.bar-order .sounding')).toHaveText(/1.*A/)
  await expect(p.locator('.bar-order .sounding')).toHaveText(/2.*A/, { timeout: 6000 })
  await button(p, 'Stop').click()
  await button(p, 'Share').click()
  const link = await p.getByLabel('Link', { exact: true }).inputValue()
  const song = unpack(new URL(link).hash)!.beat
  expect(song.sequence?.order).toEqual([0, 0, 1, 0])
  expect(song.sequence?.patterns[1][0][1]).toBe('1')
  await button(p, 'Close').click()
  await button(p, 'Export').click()
  const mix = await download(p, 'Full mix')
  const zip = unzipSync(await download(p, 'Separate tracks'))
  const mid = await download(p, 'Drum pattern')
  expect(mix.length).toBe(44 + Math.round((mix.readUInt32LE(24) * 240 * 4) / 92) * 2)
  expect(Object.values(zip)).toHaveLength(6)
  expect(Object.values(zip).every((x) => x.length === mix.length)).toBe(true)
  expect(mid).toEqual(Buffer.from(midi(song)))
  await p.goto(link)
  await button(p, 'Remix this beat').click()
  await button(p, 'Arrange').click()
  await expect(p.locator('.bar-order button')).toHaveCount(4)
})
test('the grid stays in reach on first paint, even with a sixteen-bar draft', async ({ page: p }) => {
  const beat = presets[0]
  const sequence = { slot: 0, patterns: [beat.grid], order: Array(16).fill(0), song: true }
  await p.addInitScript(
    (beat) => localStorage.setItem('bm.draft.1', JSON.stringify({ beat, slug: 'beat-sequencer' })),
    { ...beat, sequence },
  )
  for (const path of ['/', '/beat-sequencer/', '/drum-pad/', '/soundboard/']) {
    await open(p, path)
    await expect(button(p, 'Song 16 bars')).toHaveAttribute('aria-pressed', 'true')
    await expect(p.locator('.bar-order')).toBeHidden()
    await p.evaluate(() => document.fonts.ready)
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 1280, height: 720 },
    ]) {
      await p.setViewportSize(viewport)
      await expect(p.locator('.voice').last()).toBeInViewport({ ratio: 1 })
      const first = (await p.locator('.voice').first().boundingBox())!
      if (path === '/' || path === '/beat-sequencer/') expect(first.y).toBeLessThan(450)
      expect(await p.evaluate(() => scrollY)).toBe(0)
    }
    if (path === '/drum-pad/' || path === '/soundboard/') {
      await p.setViewportSize({ width: 320, height: 568 })
      await expect(p.locator('.sound-key').last()).toBeInViewport({ ratio: 1 })
      await expect(p.locator('.sound-controls')).toHaveCount(0)
    }
  }
})
test('long sequences stay aligned to one frame, maintain the seam and encode long MIDI rests', () => {
  const rest = instrumentsSilence()
  const pattern = presets[0]
  const seq = { patterns: [pattern.grid, rest], slot: 0, order: [0, ...Array(15).fill(1)], song: true }
  const beat: Beat = { ...pattern, sequence: seq }
  const rate = 44100
  const { mix } = render(beat, rate, synth(beat.kit, rate))
  expect(Math.abs(mix.length - (16 * 240 * rate) / beat.bpm)).toBeLessThan(0.51)
  expect(Math.abs(mix[0] - mix[mix.length - 1])).toBeLessThan(0.01)
  expect(validBeat({ ...beat, sequence: { ...seq, order: [9] } })).toBe(false)
  const file = midi(beat)
  let pos = 22,
    ticks = 0
  while (pos < file.length) {
    let v = 0
    do {
      v = (v << 7) | (file[pos] & 127)
    } while (file[pos++] & 128)
    ticks += v
    if (file[pos] === 255) {
      pos += 2
      const n = file[pos++]
      pos += n
    } else pos += 3
  }
  expect(ticks).toBe(1920 * 16)
  function instrumentsSilence() {
    return Array(6).fill(silence)
  }
})

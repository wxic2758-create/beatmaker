import { test, expect, type Locator, type Page } from '@playwright/test'

test.use({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } })

const kick = (p: Page, step: number) => p.locator(`[data-track="0"][data-step="${step}"]`)

async function center(target: Locator) {
  const box = (await target.boundingBox())!
  return { clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 }
}

// Send moves to the initial pad, just like a captured touch pointer.
async function pointer(target: Locator, event: string, over = target) {
  await target.dispatchEvent('pointer' + event, {
    pointerId: 8,
    isPrimary: true,
    button: 0,
    pointerType: 'touch',
    ...(await center(over)),
  })
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.locator('[data-ready]').waitFor()
})

test('mobile touch targets include the gutters, with distinct mute and drum controls', async ({ page }) => {
  const mute = page.getByRole('button', { name: 'Mute · Kick', exact: true })
  for (const [width, minimum] of [
    [320, 24],
    [360, 27],
    [390, 30],
  ]) {
    await page.setViewportSize({ width, height: 844 })
    const pad = (await kick(page, 2).boundingBox())!
    const speaker = (await mute.boundingBox())!
    expect(pad.width).toBeGreaterThanOrEqual(minimum)
    expect(pad.height).toBeGreaterThanOrEqual(44)
    expect(speaker.width).toBeGreaterThanOrEqual(32)
    expect(speaker.height).toBeGreaterThanOrEqual(44)
    expect(speaker.x + speaker.width).toBeLessThanOrEqual(pad.x)
  }
  await mute.tap()
  await expect(mute).toHaveAttribute('aria-pressed', 'true')
  await kick(page, 2).tap({ position: { x: 1, y: 15 } })
  await expect(kick(page, 2)).toHaveAttribute('data-value', '1')
})

test('a vertical swipe or pointer cancellation leaves the beat and undo history untouched', async ({
  page,
}) => {
  const pad = kick(page, 2)
  await expect(pad).toHaveCSS('touch-action', /pan-y/)
  await pointer(pad, 'down')
  await pointer(pad, 'move', page.locator('[data-track="1"][data-step="2"]'))
  await pointer(pad, 'up')
  await pointer(pad, 'down')
  await pointer(pad, 'cancel')
  await expect(pad).toHaveAttribute('data-value', '0')
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled()
})

test('hold for one soft hit, then draw or erase across skipped pads with a single undo', async ({ page }) => {
  const pad = kick(page, 2)
  const undo = page.getByRole('button', { name: 'Undo', exact: true })
  await pointer(pad, 'down')
  await expect(pad).toHaveAttribute('data-value', '2')
  await expect(pad).toHaveAccessibleName(/Soft hit/)
  await pointer(pad, 'up')
  await undo.tap()
  await expect(pad).toHaveAttribute('data-value', '0')
  const count = page.locator('[data-track="0"][aria-pressed="true"]')
  await pointer(pad, 'down')
  await pointer(pad, 'move', kick(page, 6))
  await pointer(pad, 'up', kick(page, 6))
  await expect(count).toHaveCount(9)
  await pointer(kick(page, 6), 'down')
  await pointer(kick(page, 6), 'move', pad)
  await pointer(kick(page, 6), 'up', pad)
  await expect(count).toHaveCount(4)
  await undo.tap()
  await expect(count).toHaveCount(9)
  await undo.tap()
  await expect(count).toHaveCount(4)
})

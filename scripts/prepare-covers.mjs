// Static export has no image server. Regenerate these delivery sizes when the artwork changes.
import { mkdir, readdir } from 'node:fs/promises'
import sharp from 'sharp'

const base = 'public/covers'
await mkdir(base + '/thumb', { recursive: true })
for (const name of await readdir(base)) {
  if (!name.endsWith('.webp')) continue
  const source = sharp(base + '/' + name)
  const { width, height } = await source.metadata()
  // Follow the 77% focal point used by the library tiles rather than centering on the skyline.
  const crop = Math.min(width, 2 * height)
  const left = Math.round((width - crop) * 0.77)
  await source
    .clone()
    .extract({ left, top: 0, width: crop, height })
    .resize(480)
    .webp({ quality: 79, effort: 6 })
    .toFile(base + '/thumb/' + name)
  if (name === 'lofi.webp') {
    await source
      .clone()
      .resize(1104)
      .webp({ quality: 87, effort: 6 })
      .toFile(base + '/thumb/lofi-hero.webp')
    await source
      .resize(1620)
      .webp({ quality: 86, effort: 6 })
      .toFile(base + '/thumb/lofi-retina.webp')
  }
}

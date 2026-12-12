import { type Beat, instruments, cover, styles, colors, audible } from './beat'
import { type Engine, render, wav, midi } from './drum-audio'
import type { Copy } from './locales'

export function save(file: Blob, filename: string) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  try {
    a.click()
  } finally {
    a.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 30000)
  }
}
export const base = (b: Beat) => b.name.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_') + '-' + b.bpm + 'bpm'

export async function prepareFile(format: 'mix' | 'stems' | 'pattern', beat: Beat, engine: Engine) {
  const name = base(beat)
  if (format === 'pattern') {
    const file = new Blob([midi(beat)], { type: 'audio/midi' })
    return () => save(file, name + '.mid')
  }
  const rate = engine.ctx.sampleRate
  const { mix, tracks } = render(beat, rate, await engine.sounds(beat), format === 'stems')
  if (format === 'mix') {
    const file = new Blob([wav(mix, rate)], { type: 'audio/wav' })
    return () => save(file, name + '.wav')
  } else {
    const { zipSync } = await import('fflate')
    const files = Object.fromEntries(
      tracks.map((a, i) => [i + 1 + '-' + instruments[i] + '.wav', wav(a, rate)]),
    )
    const file = new Blob([new Uint8Array(zipSync(files, { level: 1 }))], { type: 'application/zip' })
    return () => save(file, name + '.zip')
  }
}
async function drawVerifiedCode(c: CanvasRenderingContext2D, url: string) {
  const [qr, { default: decode }] = await Promise.all([import('qrcode'), import('jsqr')])
  // Leave four blank modules on every edge and align every module to whole pixels.
  const margin = 4
  const options = { margin, errorCorrectionLevel: 'M' as const }
  const symbol = qr.create(url, options)
  const scale = Math.floor(364 / (symbol.modules.size + 2 * margin))
  const { width, height } = c.canvas
  // Test the final composition. Other features on the card can confuse a scanner.
  const masks = new Set([symbol.maskPattern, 0, 3, 6] as const)
  for (const maskPattern of masks) {
    const code = await qr.toCanvas(url, { ...options, scale, maskPattern })
    c.drawImage(code, 840 - (code.width >> 1), 1138 - (code.height >> 1))
    const pixels = c.getImageData(0, 0, width, height)
    if (decode(pixels.data, width, height, { inversionAttempts: 'dontInvert' })?.data === url) return true
  }
  return false
}

function drawTextBlock(c: CanvasRenderingContext2D, message: string, kind: 'title' | 'note') {
  const title = kind === 'title'
  const width = title ? 948 : 558
  const height = title ? 100 : 200
  // Keep short paragraphs and wrap long words without splitting emoji or CJK characters.
  const text = message.split(/\n+/).length > 4 ? message.replace(/\s+/g, ' ') : message.replace(/\n+/g, '\n')
  const words = [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)]
  const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  for (let size = title ? 80 : 44; size >= 14; size--) {
    c.font = title
      ? '800 ' + size + 'px "Manrope Variable",sans-serif'
      : '600 ' + size + 'px "Inter Variable",sans-serif'
    const lines: string[] = []
    let line = ''
    for (const { segment: word } of words) {
      if (line && (word === '\n' || c.measureText(line + word).width > width)) {
        lines.push(line.trimEnd())
        line = ''
      }
      if (!line && !word.trim()) continue
      if (c.measureText(word).width <= width) {
        line += word
        continue
      }
      for (const { segment: s } of graphemes.segment(word)) {
        if (line && c.measureText(line + s).width > width) {
          lines.push(line)
          line = ''
        }
        line += s
      }
    }
    lines.push(line)
    const leading = Math.ceil(size * 1.25)
    const block = lines.length * leading
    if (block > height && size > 14) continue
    const y = title ? 494 + Math.floor((height - block) / 2) : 974
    lines.forEach((line, i) => c.fillText(line, 66, y + size + i * leading, width))
    return
  }
}

export async function card(b: Beat, note: string, url: string, t: Pick<Copy, 'gift' | 'scanCard'>) {
  const artwork = new Image()
  artwork.src = cover(b.cover)
  await Promise.all([artwork.decode(), document.fonts.ready])
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1350
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  c.fillStyle = '#141321'
  c.fillRect(0, 0, 1080, 1350)
  const w = (artwork.width / artwork.height) * 600
  c.drawImage(artwork, (1080 - w) * (b.cover === 0 ? 0.84 : 0.78), 0, w, 600)
  const gradient = c.createLinearGradient(0, 260, 0, 600)
  gradient.addColorStop(0, '#14132100')
  gradient.addColorStop(1, '#141321')
  c.fillStyle = gradient
  c.fillRect(0, 260, 1080, 340)
  c.fillStyle = '#d1b8ff'
  c.font = 'bold 32px "Inter Variable",sans-serif'
  c.fillText(styles[b.style][1].toUpperCase() + '   ·   ' + b.bpm + ' BPM', 66, 476)
  c.fillStyle = 'white'
  drawTextBlock(c, b.name, 'title')
  b.grid.forEach((line, r) => {
    for (let i = 0; i < 16; i++) {
      c.fillStyle = line[i] === '0' ? '#302f40' : colors[r]
      c.globalAlpha = (audible(b, r) ? 1 : 0.28) * (line[i] === '2' ? 0.5 : 1)
      c.beginPath()
      c.roundRect(66 + i * 59.6, 631 + r * 53, 51, 44, 8)
      c.fill()
    }
  })
  c.globalAlpha = 1
  c.fillStyle = '#efeaff'
  drawTextBlock(c, note || t.gift, 'note')
  c.fillStyle = '#bfabff'
  c.font = '750 38px "Inter Variable",sans-serif'
  c.fillText(t.scanCard + '  →', 66, 1230, 558)
  c.fillStyle = '#efeaff'
  c.font = '800 36px "Manrope Variable",sans-serif'
  c.fillText('beatmaker', 66, 1290, 196)
  c.fillStyle = '#bab6d2'
  c.font = '500 29px "Inter Variable",sans-serif'
  c.fillText('·  ' + new URL(url).hostname, 282, 1289, 342)
  if (!(await drawVerifiedCode(c, url))) return false
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej()), 'image/png'))
  save(blob, base(b) + '.png')
  return true
}

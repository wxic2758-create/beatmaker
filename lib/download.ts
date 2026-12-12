import { type Beat, instruments, cover, styles, colors } from './beat'
import { type Engine, render, wav, midi } from './drum-audio'

function save(file: Blob, filename: string) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 30000)
}
const base = (b: Beat) => b.name.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_') + '-' + b.bpm + 'bpm'

export async function exportFile(format: 'mix' | 'stems' | 'pattern', beat: Beat, engine: Engine) {
  const name = base(beat)
  if (format === 'pattern') {
    save(new Blob([midi(beat)], { type: 'audio/midi' }), name + '.mid')
    return
  }
  const rate = engine.ctx.sampleRate
  const { mix, tracks } = render(beat, rate, await engine.samples(beat.kit), format === 'stems')
  if (format === 'mix') {
    save(new Blob([wav(mix, rate)], { type: 'audio/wav' }), name + '.wav')
  } else {
    const { zipSync } = await import('fflate')
    const files = Object.fromEntries(
      tracks.map((a, i) => [i + 1 + '-' + instruments[i] + '.wav', wav(a, rate)]),
    )
    save(new Blob([new Uint8Array(zipSync(files, { level: 1 }))], { type: 'application/zip' }), name + '.zip')
  }
}
export async function card(b: Beat, note: string, url: string, gift: string) {
  const artwork = new Image()
  artwork.src = cover(b.cover)
  const [qr] = await Promise.all([import('qrcode'), artwork.decode(), document.fonts.ready])
  const code = await qr.toCanvas(url, { margin: 4, width: 300, errorCorrectionLevel: 'M' })
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1350
  const c = canvas.getContext('2d')!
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
  c.font = '800 80px "Manrope Variable",sans-serif'
  c.fillText(b.name, 64, 574, 948)
  b.grid.forEach((line, r) => {
    for (let i = 0; i < 16; i++) {
      c.fillStyle = line[i] === '0' ? '#302f40' : colors[r]
      c.globalAlpha = b.muted & (1 << r) ? 0.25 : line[i] === '2' ? 0.55 : 1
      c.beginPath()
      c.roundRect(66 + i * 59.6, 631 + r * 53, 51, 44, 8)
      c.fill()
    }
  })
  c.globalAlpha = 1
  c.fillStyle = '#efeaff'
  const message = note || gift
  const lines: string[] = []
  // Measure graphemes so a long word, an emoji or a CJK message won't be clipped.
  const words = [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(message)]
  const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  let size = 44
  do {
    c.font = '600 ' + size + 'px "Inter Variable",sans-serif'
    lines.length = 0
    let line = ''
    for (const { segment: word } of words) {
      if (line && c.measureText(line + word).width > 632) {
        lines.push(line.trimEnd())
        line = ''
      }
      if (!line && !word.trim()) continue
      for (const { segment: s } of graphemes.segment(word)) {
        if (line && c.measureText(line + s).width > 632) {
          lines.push(line)
          line = ''
        }
        line += s
      }
    }
    lines.push(line)
    size--
  } while (lines.length * (size + 11) > 200 && size > 14)
  lines.forEach((line, i) => c.fillText(line, 66, 1030 + i * (size + 11), 632))
  c.fillStyle = '#bfabff'
  c.font = '800 43px "Manrope Variable",sans-serif'
  c.fillText('beatmaker', 66, 1274)
  c.imageSmoothingEnabled = false
  c.drawImage(code, 730, 989, 300, 300)
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej()), 'image/png'))
  save(blob, base(b) + '.png')
}

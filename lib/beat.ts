export const instruments = ['kick', 'snare', 'hat', 'open', 'clap', 'perc'] as const
export const colors = ['#b296ff', '#ff849e', '#ffd17b', '#69deb9', '#74bbff', '#ef98eb']
export const kits = ['Lo-Fi', '808', '909', 'Acoustic'] as const
export const styles = [
  ['lofi', 'Lo-Fi Hip Hop', 'Midnight Drift'],
  ['house', 'House', 'Sunset Drive'],
  ['trap', 'Trap', 'Neon Rush'],
  ['chill', 'Chillhop', 'Bamboo Mist'],
  ['disco', 'Disco', 'Pink Tide'],
  ['rock', 'Rock', 'Golden Hour'],
] as const
export const cover = (index: number) => '/covers/' + styles[index][0] + '.webp'
export type Beat = {
  name: string
  style: number
  cover: number
  kit: number
  bpm: number
  swing: number
  grid: string[]
  levels: number[]
  muted: number
  generation: number
}
export type Letter = { beat: Beat; note: string }
export const silence = '0000000000000000'
// Each string is a bar of sixteenths. A 2 is a ghost note.
function beat(style: number, kit: number, bpm: number, swing: number, ...grid: string[]): Beat {
  return {
    style,
    name: styles[style][2],
    cover: style,
    kit,
    bpm,
    swing,
    grid,
    levels: instruments.map(() => 85),
    muted: 0,
    generation: 0,
  }
}
export const presets = [
  beat(
    0,
    0,
    92,
    18,
    '1000001100100000',
    '0000100000001000',
    '1010101010101010',
    '0000000100000001',
    '0000100000001000',
    '0001000001000010',
  ),
  beat(
    1,
    2,
    124,
    6,
    '1000100010001000',
    '0000100000001000',
    '1202120212021202',
    '0010001000100010',
    '0000100000001000',
    '0001000000010010',
  ),
  beat(
    2,
    1,
    142,
    0,
    '1000001000010010',
    '0000000010000000',
    '1010101110101111',
    '0001000000000100',
    '0000000010000000',
    '0000000000100002',
  ),
  beat(
    3,
    0,
    78,
    30,
    '1000001001000000',
    '0000100000021000',
    '1020102010201020',
    '0000000100000000',
    '0000000000001000',
    '0001000000100001',
  ),
  beat(
    4,
    2,
    112,
    12,
    '1000100010001010',
    '0000100000001000',
    '1101100111011000',
    '0010001000100010',
    '0000100000001002',
    '1000000100010010',
  ),
  beat(
    5,
    3,
    116,
    0,
    '1000001010100000',
    '0000100000001001',
    '1010101010101000',
    '0000000000000010',
    '0000000000001000',
    '0000000000000110',
  ),
]
export function changeStep(beat: Beat, row: number, col: number, value: string) {
  const grid = beat.grid.slice()
  grid[row] = grid[row].slice(0, col) + value + grid[row].slice(col + 1)
  return { ...beat, grid }
}
export function vary(beat: Beat) {
  const base = presets[beat.style]
  const source = beat.grid.every((r) => r === silence) ? base.grid : beat.grid
  // Keep downbeats and the snare backbone. Move fills and accents around them.
  const grid = source.map((line, index) => {
    const cells = line.split('')
    const pool = [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15]
    if (index === 0) cells[0] = '1'
    if (index === 1 || index === 4) return base.grid[index]
    for (let j = 0; j < (index === 2 ? 3 : 2); j++) {
      const i = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]
      cells[i] = cells[i] === '0' ? (j ? '2' : '1') : '0'
    }
    return cells.join('')
  })
  return { ...beat, grid }
}
export function audible(b: Beat, i: number) {
  return !(b.muted & (1 << i)) && b.levels[i] > 0 && b.grid[i] !== silence
}
export function hasSound(b: Beat) {
  return b.grid.some((_, i) => audible(b, i))
}
export function position(i: number, swing: number) {
  return (i + ((i % 2) * swing) / 100) / 16
}
export function validBeat(b: Beat): boolean {
  const int = (x: number, min: number, max: number) => Number.isInteger(x) && x >= min && x <= max
  return (
    !!b &&
    typeof b.name === 'string' &&
    !!b.name.trim() &&
    b.name.length <= 48 &&
    int(b.style, 0, styles.length - 1) &&
    int(b.cover, 0, styles.length - 1) &&
    int(b.kit, 0, kits.length - 1) &&
    int(b.bpm, 40, 240) &&
    int(b.swing, 0, 50) &&
    int(b.muted, 0, 63) &&
    int(b.generation, 0, 9999) &&
    Array.isArray(b.grid) &&
    b.grid.length === 6 &&
    b.grid.every((r) => typeof r === 'string' && /^[012]{16}$/.test(r)) &&
    Array.isArray(b.levels) &&
    b.levels.length === 6 &&
    b.levels.every((v) => int(v, 0, 100))
  )
}
// A link is a snapshot, not an account, a reference to mutable storage, or a remote file.
export function pack({ beat: b, note }: Letter) {
  const data = [
    b.name,
    b.style,
    b.cover,
    b.kit,
    b.bpm,
    b.swing,
    b.grid.map((s) => parseInt(s, 3).toString(36)).join('.'),
    b.levels,
    b.muted,
    b.generation,
    note,
  ]
  return (
    '#beat=1.' +
    btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(data))))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replace(/=+$/, '')
  )
}
export function unpack(hash: string): Letter | null {
  if (!/^#beat=1\.[\w-]{1,1600}$/.test(hash)) return null
  try {
    const raw = atob(hash.slice(8).replaceAll('-', '+').replaceAll('_', '/'))
    const [name, style, cover, kit, bpm, swing, encoded, levels, muted, generation, note] = JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(raw, (c) => c.charCodeAt(0))),
    )
    if (
      typeof encoded !== 'string' ||
      !/^([a-z0-9]{1,5}\.){5}[a-z0-9]{1,5}$/.test(encoded) ||
      typeof note !== 'string' ||
      note.length > 120
    )
      return null
    const grid = encoded.split('.').map((s: string) => parseInt(s, 36).toString(3).padStart(16, '0'))
    const beat = { name, style, cover, kit, bpm, swing, grid, levels, muted, generation }
    return validBeat(beat) && hasSound(beat) ? { beat, note } : null
  } catch {
    return null
  }
}

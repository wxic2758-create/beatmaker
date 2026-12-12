import { audible, bars, instruments, position, type Beat } from './beat'
import { sampleAtRate } from './local-sounds'
const tau = 2 * Math.PI
type Samples = Float32Array[]
// Seeded noise makes each kit reproducible when a friend opens a link.
export function synth(kit: number, rate: number): Samples {
  let seed = 27541
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 2147483648 - 1
  }
  const dusty = kit === 0,
    sub = kit === 1
  return instruments.map((_, i) => {
    const data = new Float32Array(Math.ceil(rate * [sub ? 0.8 : 0.46, 0.35, 0.115, 0.46, 0.35, 0.32][i]))
    let low = 0,
      high = 0,
      phase = 0,
      prev = 0
    for (let j = 0; j < data.length; j++) {
      const t = j / rate,
        n = random()
      low += Math.min(1, (dusty ? 6300 : 11000) / rate) * (n - low)
      high += Math.min(1, 36000 / rate) * (n - high)
      const hiss = high - low,
        air = n - high
      let sample = 0
      switch (i) {
        case 0: {
          const base = sub ? 46 : dusty ? 55 : 60
          phase += ((base + 120 * Math.exp(-t * 75) + 360 * Math.exp(-t * 330)) * tau) / rate
          const body = Math.sin(phase) * Math.exp(-t * (sub ? 6.9 : dusty ? 14 : 16))
          sample = 0.88 * Math.tanh(body * (dusty ? 1.36 : 1.8) + 0.18 * hiss * Math.exp(-t * 370))
          break
        }
        case 1: {
          phase += ((dusty ? 186 : 211) * (1 + 0.5 * Math.exp(-t * 70)) * tau) / rate
          const tone = (Math.sin(phase) + 0.4 * Math.sin(phase * 1.43)) * 0.45 * Math.exp(-t * 30)
          sample = (tone + (0.46 * hiss + 0.25 * low) * Math.exp(-t * (sub ? 19 : 25))) * 1.15
          break
        }
        case 2:
        case 3: {
          const ring = Math.sign(Math.sin(tau * t * 6227)) * 0.14 + Math.sin(tau * t * 8901) * 0.16
          const env = Math.exp(-t * (i === 2 ? (sub ? 87 : 65) : 12))
          sample = (0.8 * air + 0.16 * hiss + ring) * env * (dusty ? 0.47 : 0.56)
          break
        }
        case 4: {
          const slap = t < 0.03 ? 0.8 * Math.exp(-(t % 0.01) * 260) : 0
          sample = (0.34 * hiss + 0.33 * low) * (slap + 0.58 * Math.exp(-t * 16))
          break
        }
        case 5: {
          phase += (tau * ((dusty ? 623 : sub ? 894 : 381) + 240 * Math.exp(-t * 115))) / rate
          sample =
            (0.33 * Math.sin(phase) + 0.15 * Math.sin(phase * 1.58) + 0.17 * hiss) *
            Math.exp(-t * (kit === 3 ? 21 : 47))
        }
      }
      prev += (sample - prev) * (dusty ? 0.64 : 1)
      data[j] = prev * Math.min(1, j / 10, (data.length - j - 1) / 180)
    }
    return data
  })
}
function timeline(b: Beat) {
  const grids = bars(b)
  return { ...b, grid: instruments.map((_, row) => grids.map((g) => g[row]).join('')) }
}
export function render(beat: Beat, rate: number, sounds: Samples, split = false) {
  const b = timeline(beat)
  const count = b.grid[0].length
  const length = Math.round((rate * 240 * count) / (16 * b.bpm))
  const frame = (step: number) => Math.round((position(step, b.swing) * length * 16) / count)
  const mix = new Float32Array(length)
  const tracks = split ? sounds.map(() => new Float32Array(length)) : []
  b.grid.forEach((line, row) => {
    if (!audible(b, row)) return
    const sample = sounds[row]
    for (let i = 0; i < count; i++) {
      if (line[i] === '0') continue
      const velocity = ((line[i] === '2' ? 0.46 : 1) * b.levels[row]) / 100
      let at = frame(i)
      // Open hats are choked by the next closed hat, also across the seam.
      let end = sample.length
      // A custom clip plays until retriggered on that track. It can ring across bar boundaries.
      const choke = b.voices?.[row] ? row : row === 3 && audible(b, 2) ? 2 : -1
      if (choke >= 0) {
        for (let d = 1; d <= count; d++) {
          if (b.grid[choke][(i + d) % count] !== '0') {
            end = Math.min(end, frame(i + d) - at)
            break
          }
        }
      }
      for (let j = 0; j < end; j++) {
        if (at >= length) at = 0
        const value = sample[j] * velocity * Math.min(1, (end - j) / 70)
        mix[at] += value
        if (split) tracks[row][at] += value
        at++
      }
    }
  })
  // One gain for every stem so the sum is the preview, even for a dense bar.
  let peak = 0.95
  for (const sample of mix) peak = Math.max(peak, Math.abs(sample))
  for (const channel of [mix, ...tracks]) {
    for (let j = 0; j < length; j++) channel[j] *= 0.95 / peak
  }
  return { mix, tracks }
}
export function wav(x: Float32Array, rate: number) {
  const raw = new ArrayBuffer(44 + x.length * 2),
    v = new DataView(raw)
  function text(i: number, s: string) {
    for (let j = 0; j < s.length; j++) v.setUint8(i + j, s.charCodeAt(j))
  }
  text(0, 'RIFF')
  v.setUint32(4, raw.byteLength - 8, true)
  text(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  text(36, 'data')
  v.setUint32(40, x.length * 2, true)
  for (let i = 0; i < x.length; i++)
    v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), true)
  return new Uint8Array(raw)
}
export function midi(input: Beat) {
  const beat = timeline(input)
  const count = beat.grid[0].length
  // Format 0, 480 ticks/quarter, General MIDI percussion channel.
  const tempo = Math.round(60e6 / beat.bpm)
  const bytes = [0, 255, 81, 3, tempo >> 16, (tempo >> 8) & 255, tempo & 255, 0, 255, 88, 4, 4, 2, 24, 8]
  const events: number[][] = []
  beat.grid.forEach((line, i) => {
    if (!audible(beat, i)) return
    const note = [36, 38, 42, 46, 39, 45][i]
    for (let c = 0; c < count; c++) {
      if (line[c] === '0') continue
      const tick = Math.round(position(c, beat.swing) * 1920)
      events.push(
        [tick, 153, note, Math.max(1, Math.round(beat.levels[i] * (line[c] === '2' ? 0.55 : 1.2)))],
        [tick + 48, 137, note, 0],
      )
    }
  })
  events.push([120 * count, 255, 47, 0])
  let last = 0
  for (const [time, ...message] of events.sort((a, b) => a[0] - b[0])) {
    const delta = time - last
    if (delta > 16383) bytes.push(128 | (delta >> 14))
    if (delta > 127) bytes.push(128 | ((delta >> 7) & 127))
    bytes.push(delta & 127, ...message)
    last = time
  }
  return new Uint8Array([
    77,
    84,
    104,
    100,
    0,
    0,
    0,
    6,
    0,
    0,
    0,
    1,
    1,
    224,
    77,
    84,
    114,
    107,
    0,
    0,
    bytes.length >> 8,
    bytes.length & 255,
    ...bytes,
  ])
}
type Voice = { node: AudioBufferSourceNode; level: GainNode; start: number }
export class Engine {
  ctx = new AudioContext({ latencyHint: 'interactive' })
  output = this.ctx.createGain()
  bank = new Map<number, Promise<Samples>>()
  voice?: Voice
  private queued?: Voice
  revision = 0
  pads = new Map<number, Voice>()
  private hits = instruments.map(() => 0)
  constructor() {
    this.output.connect(this.ctx.destination)
  }
  async samples(kit: number) {
    if (!this.bank.has(kit)) {
      this.bank.set(kit, Promise.resolve(synth(kit, this.ctx.sampleRate)))
    }
    try {
      return await this.bank.get(kit)!
    } catch (e) {
      this.bank.delete(kit)
      throw e
    }
  }
  async sounds(beat: Beat) {
    const builtIn = await this.samples(beat.kit)
    if (!beat.voices?.some(Boolean)) return builtIn
    return Promise.all(
      builtIn.map((original, row) => {
        const id = beat.voices?.[row]
        return id && bars(beat).some((grid) => audible({ ...beat, grid }, row))
          ? sampleAtRate(id, this.ctx.sampleRate)
          : original
      }),
    )
  }
  volume(v: number) {
    this.output.gain.setTargetAtTime(v / 100, this.ctx.currentTime, 0.01)
  }
  buffer(pcm: Float32Array) {
    const b = this.ctx.createBuffer(1, pcm.length, this.ctx.sampleRate)
    b.getChannelData(0).set(pcm)
    return b
  }
  stopPad(row: number) {
    this.hits[row]++
    const voice = this.pads.get(row)
    if (!voice) return
    this.pads.delete(row)
    const now = this.ctx.currentTime
    voice.level.gain.setTargetAtTime(0, now, 0.002)
    voice.node.stop(now + 0.012)
  }
  stopPads() {
    instruments.forEach((_, i) => this.stopPad(i))
  }
  async audition(b: Beat, row: number, soft = false, loop = false, ended?: () => void) {
    this.stopPad(row)
    const token = this.hits[row]
    const id = b.voices?.[row]
    const [, sample] = await Promise.all([
      this.ctx.resume(),
      id ? sampleAtRate(id, this.ctx.sampleRate) : this.samples(b.kit).then((s) => s[row]),
    ])
    if (token !== this.hits[row]) return
    const src = this.ctx.createBufferSource(),
      gain = this.ctx.createGain()
    src.buffer = this.buffer(sample)
    src.loop = loop
    gain.gain.value = (b.levels[row] / 100) * (soft ? 0.46 : 1)
    src.connect(gain).connect(this.output)
    const voice = { node: src, level: gain, start: this.ctx.currentTime }
    this.pads.set(row, voice)
    src.onended = () => {
      if (this.pads.get(row) === voice) {
        this.pads.delete(row)
        ended?.()
      }
    }
    src.start()
  }
  phase(now = this.ctx.currentTime) {
    if (this.queued && this.ctx.currentTime >= this.queued.start) {
      this.voice = this.queued
      this.queued = undefined
    }
    const v = this.voice
    return v ? Math.max(0, (now - v.start) / v.node.buffer!.duration) % 1 : 0
  }
  fade(at: number) {
    this.phase()
    this.queued?.node.stop()
    this.queued = undefined
    if (!this.voice) return
    const { node, level } = this.voice
    level.gain.cancelScheduledValues(at)
    level.gain.setValueAtTime(level.gain.value, at)
    level.gain.linearRampToValueAtTime(0, at + 0.008)
    node.stop(at + 0.009)
    this.voice = undefined
  }
  stop() {
    this.revision++
    this.fade(this.ctx.currentTime)
  }
  async play(beat: Beat, restart = false, overdub = false) {
    const id = ++this.revision,
      ctx = this.ctx
    const [, sounds] = await Promise.all([ctx.resume(), this.sounds(beat)])
    if (id !== this.revision) return
    const node = ctx.createBufferSource(),
      level = ctx.createGain()
    node.buffer = this.buffer(render(beat, ctx.sampleRate, sounds).mix)
    node.loop = true
    node.connect(level).connect(this.output)
    // A live hit already sounded. Start its quantized version on the following pass.
    const phase = this.phase()
    if (overdub && this.voice && this.voice.node.buffer!.length === node.buffer.length) {
      const boundary =
        this.queued?.start ?? Math.max(ctx.currentTime, this.voice.start) + (1 - phase) * node.buffer.duration
      this.queued?.node.stop()
      node.start(boundary)
      this.voice.node.stop(boundary)
      this.queued = { node, level, start: boundary }
      return
    }
    // Loop on the audio clock. Crossfade edits at the same musical position.
    const at = ctx.currentTime + 0.008,
      offset = restart ? 0 : this.phase(at) * node.buffer.duration
    if (this.voice) {
      level.gain.setValueAtTime(0, at)
      level.gain.linearRampToValueAtTime(1, at + 0.008)
      this.fade(at)
    }
    this.voice = { node, level, start: at - offset }
    node.start(at, offset)
  }
  dispose() {
    this.stopPads()
    this.stop()
    void this.ctx.close()
  }
}

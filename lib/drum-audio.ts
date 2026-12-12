import { audible, instruments, position, type Beat } from './beat'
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
async function acoustic(ctx: AudioContext) {
  const sounds = synth(3, ctx.sampleRate)
  await Promise.all(
    ['kick', 'snare', 'hat'].map(async (voice, i) => {
      const response = await fetch('/drums/' + voice + '.mp3')
      if (!response.ok) throw Error()
      const audio = await ctx.decodeAudioData(await response.arrayBuffer())
      const data = new Float32Array(audio.length)
      for (let c = 0; c < audio.numberOfChannels; c++) {
        const samples = audio.getChannelData(c)
        for (let s = 0; s < data.length; s++) data[s] += samples[s] / audio.numberOfChannels
      }
      let peak = 0
      for (const x of data) peak = Math.max(peak, Math.abs(x))
      sounds[i] = data.map((x) => (x * [0.88, 0.76, 0.31][i]) / (peak || 1))
    }),
  )
  return sounds
}
export function render(b: Beat, rate: number, sounds: Samples, split = false) {
  const length = Math.round((rate * 240) / b.bpm)
  const mix = new Float32Array(length)
  const tracks = split ? sounds.map(() => new Float32Array(length)) : []
  b.grid.forEach((line, row) => {
    if (!audible(b, row)) return
    const sample = sounds[row]
    for (let i = 0; i < 16; i++) {
      if (line[i] === '0') continue
      const velocity = ((line[i] === '2' ? 0.46 : 1) * b.levels[row]) / 100
      let at = Math.round(position(i, b.swing) * length)
      // Open hats are choked by the next closed hat, also across the seam.
      let end = sample.length
      if (row === 3 && audible(b, 2)) {
        for (let d = 1; d <= 16; d++) {
          if (b.grid[2][(i + d) % 16] !== '0') {
            end = Math.min(end, Math.round(position(i + d, b.swing) * length) - at)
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
export function midi(beat: Beat) {
  // Format 0, 480 ticks/quarter, General MIDI percussion channel.
  const tempo = Math.round(60e6 / beat.bpm)
  const bytes = [0, 255, 81, 3, tempo >> 16, (tempo >> 8) & 255, tempo & 255, 0, 255, 88, 4, 4, 2, 24, 8]
  const events: number[][] = []
  beat.grid.forEach((line, i) => {
    if (!audible(beat, i)) return
    const note = [36, 38, 42, 46, 39, 45][i]
    for (let c = 0; c < 16; c++) {
      if (line[c] === '0') continue
      const tick = Math.round(position(c, beat.swing) * 1920)
      events.push(
        [tick, 153, note, Math.max(1, Math.round(beat.levels[i] * (line[c] === '2' ? 0.55 : 1.2)))],
        [tick + 48, 137, note, 0],
      )
    }
  })
  events.push([1920, 255, 47, 0])
  let last = 0
  for (const [time, ...message] of events.sort((a, b) => a[0] - b[0])) {
    const delta = time - last
    if (delta > 127) bytes.push(128 | (delta >> 7))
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
  ctx = new AudioContext()
  output = this.ctx.createGain()
  bank = new Map<number, Promise<Samples>>()
  voice?: Voice
  revision = 0
  constructor() {
    this.output.connect(this.ctx.destination)
  }
  async samples(kit: number) {
    if (!this.bank.has(kit)) {
      this.bank.set(kit, kit === 3 ? acoustic(this.ctx) : Promise.resolve(synth(kit, this.ctx.sampleRate)))
    }
    try {
      return await this.bank.get(kit)!
    } catch (e) {
      this.bank.delete(kit)
      throw e
    }
  }
  volume(v: number) {
    this.output.gain.setTargetAtTime(v / 100, this.ctx.currentTime, 0.01)
  }
  buffer(pcm: Float32Array) {
    const b = this.ctx.createBuffer(1, pcm.length, this.ctx.sampleRate)
    b.getChannelData(0).set(pcm)
    return b
  }
  async audition(b: Beat, row: number, soft = false) {
    const id = this.revision
    const [, samples] = await Promise.all([this.ctx.resume(), this.samples(b.kit)])
    if (id !== this.revision) return
    const src = this.ctx.createBufferSource(),
      gain = this.ctx.createGain()
    src.buffer = this.buffer(samples[row])
    gain.gain.value = (b.levels[row] / 100) * (soft ? 0.46 : 1)
    src.connect(gain).connect(this.output)
    src.start()
  }
  phase(now = this.ctx.currentTime) {
    const v = this.voice
    return v ? Math.max(0, (now - v.start) / v.node.buffer!.duration) % 1 : 0
  }
  fade(at: number) {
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
  async play(beat: Beat, restart = false) {
    const id = ++this.revision,
      ctx = this.ctx
    const [, sounds] = await Promise.all([ctx.resume(), this.samples(beat.kit)])
    if (id !== this.revision) return
    const node = ctx.createBufferSource(),
      level = ctx.createGain()
    node.buffer = this.buffer(render(beat, ctx.sampleRate, sounds).mix)
    node.loop = true
    node.connect(level).connect(this.output)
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
    this.stop()
    void this.ctx.close()
  }
}

export const voices = ['kick','snare','hat'] as const
export function mixBar(context: AudioContext, sounds: AudioBuffer[], grid: boolean[][], bpm: number) {
 const size=Math.round(context.sampleRate*240/bpm)
 const result=context.createBuffer(1,size,context.sampleRate)
 const out=result.getChannelData(0)
 grid.forEach((steps,row)=>{
  const sound=sounds[row]
  const mono=new Float32Array(sound.length)
  for(let channel=0;channel<sound.numberOfChannels;channel++){
   const data=sound.getChannelData(channel)
   for(let j=0;j<data.length;j++)mono[j]+=data[j]/sound.numberOfChannels
  }
  let peak=0.001
  for(const x of mono) peak=Math.max(peak,Math.abs(x))
  // The short closed hat needs more peak headroom than the sustained drums
  // to keep its integrated energy within 4 dB of a kick or snare.
  const gain=[0.8,0.69,0.91][row]/peak
  steps.forEach((hit,i)=>{
   if(!hit)return
   const at=Math.round(i*size/16)
   // Fold the previous repetition's tail into the start: equivalent to a
   // full pre-roll and cutting one complete steady-state bar.
   for(let j=0;j<mono.length;j++) out[(at+j)%size]+=mono[j]*gain*Math.min(1,(mono.length-1-j)/(.003*context.sampleRate),j/(.0004*context.sampleRate))
  })
 })
 let peak=0.96
 for(const x of out) peak=Math.max(peak,Math.abs(x))
 for(let i=0;i<size;i++)out[i]*=0.96/peak
 return result
}

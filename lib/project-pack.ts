import { zipSync, unzipSync, strToU8, strFromU8, type Zippable } from 'fflate'
import { instruments, validBeat, pack, unpack, hasSound, type Beat } from './beat'
import { readSound, restoreClips, type LocalSound } from './local-sounds'
import { midi, render, wav, type Engine } from './drum-audio'

export async function createPack(b: Beat, engine: Engine) {
  const rate = engine.ctx.sampleRate
  const whole = b.sequence ? { ...b, sequence: { ...b.sequence, song: true } } : b
  const song = hasSound(whole) ? whole : b
  const privateClips = await Promise.all(
    instruments.map((_, i) => (b.voices?.[i] ? readSound(b.voices[i]!) : null)),
  )
  const files: Zippable = {
    'project.json': [
      strToU8(
        JSON.stringify({
          format: 'freebeatstudio-1',
          beat: pack({ beat: b, note: '' }),
          rates: privateClips.map((s) => s?.rate ?? null),
        }),
      ),
      { level: 0 },
    ],
    'drums.mid': midi(song),
  }
  privateClips.forEach((clip, i) => {
    if (clip) files['clips/' + i + '.f32'] = [new Uint8Array(clip.data.buffer), { level: 0 }]
  })
  const { mix, tracks } = render(song, rate, await engine.sounds(song), true)
  files['mix.wav'] = wav(mix, rate)
  tracks.forEach((track, i) => {
    files['stems/' + (i + 1) + '-' + instruments[i] + '.wav'] = wav(track, rate)
  })
  return new Blob([new Uint8Array(zipSync(files, { level: 1 }))], { type: 'application/zip' })
}

export async function openPack(file: File) {
  const invalid = () => {
    throw Error('Invalid project pack')
  }
  if (!file.size || file.size > 320 * 1024 * 1024) invalid()
  // Read only our bounded, uncompressed project and audio entries. Never extract paths to disk.
  const seen = new Set<string>()
  const parts = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (e) => {
      if (e.name !== 'project.json' && !/^clips\/[0-5]\.f32$/.test(e.name)) return false
      if (
        seen.has(e.name) ||
        e.compression !== 0 ||
        e.size !== e.originalSize ||
        e.size > (e.name === 'project.json' ? 8192 : 192000 * 10 * 4)
      )
        invalid()
      seen.add(e.name)
      return true
    },
  })
  const data = JSON.parse(strFromU8(parts['project.json']))
  const beat = unpack(data.beat)?.beat
  if (
    !beat ||
    data.format !== 'freebeatstudio-1' ||
    !Array.isArray(data.rates) ||
    data.rates.length !== instruments.length
  )
    return invalid()
  const clips: LocalSound[] = []
  const ids = data.rates.map((rate, i) => {
    if (rate === null) return null
    const bytes = parts['clips/' + i + '.f32']
    if (
      !Number.isInteger(rate) ||
      rate < 8000 ||
      rate > 192000 ||
      !bytes?.length ||
      bytes.length % 4 ||
      bytes.length > rate * 40
    )
      invalid()
    const sound = { id: crypto.randomUUID(), rate, data: new Float32Array(bytes.slice().buffer) }
    if (sound.data.some((v) => !Number.isFinite(v) || Math.abs(v) > 1)) invalid()
    clips.push(sound)
    return sound.id
  })
  if (clips.length) beat.voices = ids
  if (!validBeat(beat)) return invalid()
  await restoreClips(clips)
  return beat
}

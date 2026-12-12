// Store mono PCM only. No original files, paths, source tags or names leave the file picker.
export type LocalSound = { id: string; rate: number; data: Float32Array }
const cache = new Map<string, LocalSound>()
const store = 'sounds'
const unavailable = 'Local storage is unavailable. Allow site storage or free some space.'
export const missing = 'A local sound is missing. Replace or reset its pad in Soundboard.'
async function transact<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open('beatmaker.audio', 1)
    open.onupgradeneeded = () => open.result.createObjectStore(store, { keyPath: 'id' })
    open.onerror = () => reject(Error(unavailable))
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction(store, mode)
      const request = run(tx.objectStore(store))
      tx.oncomplete = () => {
        db.close()
        resolve(request.result)
      }
      tx.onabort = () => {
        db.close()
        reject(Error(unavailable))
      }
    }
  })
}
function remember(sound: LocalSound) {
  if (cache.size >= 12) cache.delete(cache.keys().next().value!)
  cache.set(sound.id, sound)
  return sound
}
export async function readSound(id: string) {
  const cached = cache.get(id)
  if (cached) return cached
  const item: LocalSound | undefined = await transact('readonly', (s) => s.get(id))
  if (
    !item ||
    !(item.data instanceof Float32Array) ||
    !Number.isFinite(item.rate) ||
    item.rate < 8000 ||
    item.rate > 192000 ||
    !item.data.length ||
    item.data.length > 10 * item.rate
  )
    throw Error(missing)
  return remember(item)
}
export async function deleteSound(id: string) {
  await transact('readwrite', (s) => s.delete(id))
  cache.delete(id)
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel('bm.deleted')
    channel.postMessage(id)
    channel.close()
  }
}
export function watchDeleted(onDelete: (id: string) => void) {
  if (typeof BroadcastChannel === 'undefined') return
  const channel = new BroadcastChannel('bm.deleted')
  channel.onmessage = ({ data }) => {
    if (typeof data !== 'string') return
    cache.delete(data)
    onDelete(data)
  }
  return () => channel.close()
}
export async function importSound(file: File, ctx: AudioContext) {
  if (!file.size || file.size > 8 * 1024 * 1024) throw Error('Choose a non-empty audio file up to 8 MB.')
  const raw = await file.arrayBuffer()
  const audio = await ctx.decodeAudioData(raw).catch(() => {
    throw Error('Could not decode this file. Try a WAV or MP3 clip.')
  })
  if (audio.duration > 10) throw Error('This clip is longer than 10 seconds. Choose a shorter sound.')
  const data = new Float32Array(audio.length)
  for (let ch = 0; ch < audio.numberOfChannels; ch++) {
    const channel = audio.getChannelData(ch)
    for (let i = 0; i < data.length; i++) data[i] += channel[i] / audio.numberOfChannels
  }
  let peak = 0
  for (let i = 0; i < data.length; i++) {
    const fade = Math.min(
      1,
      i / Math.max(1, ctx.sampleRate * 0.0005),
      (data.length - i - 1) / Math.max(1, ctx.sampleRate * 0.003),
    )
    data[i] = Number.isFinite(data[i]) ? data[i] * fade : 0
    peak = Math.max(peak, Math.abs(data[i]))
  }
  if (peak < 0.00001) throw Error('This sound is silent. Choose another file.')
  for (let i = 0; i < data.length; i++) data[i] *= 0.88 / peak
  const sound = { id: crypto.randomUUID(), rate: ctx.sampleRate, data }
  try {
    await transact('readwrite', (s) => s.add(sound))
  } catch {
    throw Error(unavailable)
  }
  return remember(sound)
}
export async function sampleAtRate(id: string, rate: number) {
  const sample = await readSound(id)
  if (sample.rate === rate) return sample.data
  const ratio = sample.rate / rate
  const output = new Float32Array(Math.round(sample.data.length / ratio))
  for (let i = 0; i < output.length; i++) {
    const pos = i * ratio,
      j = Math.floor(pos)
    output[i] = sample.data[j] + ((sample.data[j + 1] ?? 0) - sample.data[j]) * (pos - j)
  }
  return output
}
// Import all private clips together so a quota failure cannot leave a partial kit.
export async function restoreClips(sounds: LocalSound[]) {
  if (!sounds.length) return
  await transact('readwrite', (s) => sounds.map((sound) => s.add(sound)).at(-1)!)
  sounds.forEach(remember)
}

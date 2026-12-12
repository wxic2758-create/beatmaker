import { catalog, rollout } from './plans.mjs'
import { track } from './metrics'
import { useState, useEffect } from 'react'
import type { Beat } from './beat'

export type Identity = { project: string; revision: string; demo?: boolean }
export type Access = {
  meter: boolean
  enforce: boolean
  checkout: boolean
  studio: boolean
  remaining?: number
  reset?: number
  expires?: number
  renewing?: boolean
  first?: boolean
  unavailable?: boolean
  loading?: boolean
}
export const free: Access = { ...rollout, studio: false }
export function newId(): Identity {
  return { project: crypto.randomUUID(), revision: crypto.randomUUID() }
}
export type Grant = 'version' | 'kit' | 'extend' | 'reserve' | 'release' | 'pack' | 'used'
export async function access(op?: Grant, job?: string): Promise<Access> {
  try {
    const res = await fetch('/api/studio', {
      method: op ? 'POST' : 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      keepalive: op === 'pack' || op === 'release',
      ...(op ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op, job }) } : {}),
      signal: AbortSignal.timeout(6500),
    })
    if (res.status === 409) throw Error('pack-limit')
    const a = await res.json()
    if (typeof a?.enforce !== 'boolean' || typeof a?.meter !== 'boolean' || !res.ok) {
      if (res.status === 403) return { ...free, enforce: a?.enforce === true }
      return { ...free, enforce: a?.enforce === true || rollout.enforce, unavailable: true }
    }
    return {
      ...a,
      studio: a.studio === true && Number.isSafeInteger(a.expires) && Number.isInteger(a.remaining),
    }
  } catch (e) {
    if (e instanceof Error && e.message === 'pack-limit') throw e
    return { ...free, unavailable: true }
  }
}
export function paidUse() {
  if (navigator.doNotTrack !== '1')
    void access('used').then((s) => {
      if (s.studio && s.first) track('studio_first')
    })
}
export function useAccess() {
  const [plan, set] = useState<Access>({ ...free, loading: true })
  useEffect(() => {
    let live = true
    async function refresh() {
      const result = await access()
      if (live) set(result)
    }
    void refresh()
    window.addEventListener('focus', refresh)
    const timer = setInterval(refresh, 60000)
    return () => {
      live = false
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  return [plan, set] as const
}

// Serialize even across windows. The callback must be synchronous to keep IndexedDB's lock.
function store<T>(
  name: string | IDBKeyRange,
  fn: (old: any, table: IDBObjectStore) => { result: T; write?: unknown; remove?: boolean },
): Promise<T> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(Error('storage'))
      return
    }
    const open = indexedDB.open('beatmaker.workspace', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('state')
    open.onerror = () => reject(Error('storage'))
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('state', 'readwrite')
      const table = tx.objectStore('state')
      const req = typeof name === 'string' ? table.get(name) : table.getAll(name)
      let value: T
      let error: unknown
      req.onsuccess = () => {
        try {
          const { result, write, remove } = fn(req.result, table)
          value = result
          if (remove) table.delete(name)
          else if (write !== undefined && typeof name === 'string') table.put(write, name)
        } catch (e) {
          error = e
          tx.abort()
        }
      }
      tx.oncomplete = () => {
        db.close()
        resolve(value)
      }
      tx.onabort = () => {
        db.close()
        reject(error || Error('storage'))
      }
    }
  })
}
export const today = (date = new Date()) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].join('-')
type Ledger = { day: string; ids: string[]; receipts: string[] }
export type Quota = { remaining: number; repeat: boolean; blocked: boolean; day: string }
export function decision(old: Ledger | undefined, identity: Identity, enabled: boolean, day = today()) {
  const { project, revision, demo } = identity
  const ledger = { day, ids: old?.day === day ? old.ids : [], receipts: old?.receipts || [] }
  const repeat = !!demo || ledger.ids.includes(project) || ledger.receipts.includes(revision)
  const remaining = Math.max(0, catalog.dayProjects - ledger.ids.length)
  return { ledger, quota: { day, remaining, repeat, blocked: enabled && !repeat && remaining === 0 } }
}
export function usage(identity: Identity, enforce: boolean) {
  return store<Quota>('exports', (old) => ({ result: decision(old, identity, enforce).quota }))
}
function broadcast() {
  if (typeof BroadcastChannel !== 'undefined') {
    const bus = new BroadcastChannel('bm.usage')
    bus.postMessage('changed')
    bus.close()
  }
}
// A delivery is a successfully prepared file handed to the browser download manager.
// No quota is reserved for preparation, previewing, closing the dialog or rendering errors.
export async function deliver(identity: Identity, plan: Access, send: () => void) {
  let sent = false
  if (!plan.meter || identity.demo) {
    send()
    return
  }
  try {
    const result = await store<Quota>('exports', (old) => {
      const { ledger, quota } = decision(old, identity, plan.enforce)
      if (quota.blocked && !plan.studio) return { result: quota }
      send()
      sent = true
      if (!quota.repeat && !plan.studio) ledger.ids.push(identity.project)
      if (!ledger.receipts.includes(identity.revision)) ledger.receipts.push(identity.revision)
      return { result: decision(ledger, identity, plan.enforce, ledger.day).quota, write: ledger }
    })
    broadcast()
    return result
  } catch (e) {
    if (sent) return
    if (
      (!plan.enforce || plan.studio) &&
      e instanceof Error &&
      ['storage', 'SecurityError', 'InvalidStateError', 'UnknownError'].includes(
        e.message === 'storage' ? e.message : e.name,
      )
    ) {
      send()
      return
    }
    throw e
  }
}
export type Version = { beat: Beat; time: number; revision: string }
export type Project = { id: string; versions: Version[] }
export type Kit = { id: string; name: string; kit: number; levels: number[]; voices: Beat['voices'] }
export type Library = { projects: Project[]; kits: Kit[] }
export async function shelf(update?: (s: Library) => void) {
  return store<Library>('library', (old) => {
    const s: Library = old || { projects: [], kits: [] }
    update?.(s)
    return { result: s, write: update ? s : undefined }
  })
}
export function keepVersion(id: Identity, beat: Beat) {
  return shelf((s) => {
    let row = s.projects.find((p) => p.id === id.project)
    if (!row) {
      if (s.projects.length >= catalog.projects) throw Error('projects')
      row = { id: id.project, versions: [] }
      s.projects.unshift(row)
    }
    if (row.versions.some((v) => v.revision === id.revision)) throw Error('same')
    if (row.versions.length >= catalog.versions) throw Error('versions')
    row.versions.unshift({ time: Date.now(), beat, revision: id.revision })
  })
}
export function keepKit(beat: Beat, name: string) {
  return shelf((s) => {
    if (s.kits.length >= catalog.kits) throw Error('kits')
    s.kits.unshift({
      id: crypto.randomUUID(),
      name: name.trim() || beat.name,
      levels: beat.levels,
      voices: beat.voices,
      kit: beat.kit,
    })
  })
}
// WebKit private browsing can persist ArrayBuffer but rejects Blob in IndexedDB.
type Pack = { job: string; file: ArrayBuffer; ready: boolean }
// Retain the completed artifact locally before debiting it. All retries use the same random job ID.
export const cachedPack = (rev: string) => store<Pack | undefined>('pack:' + rev, (old) => ({ result: old }))
export const stagePack = (rev: string, file: ArrayBuffer) =>
  store<Pack>('pack:' + rev, (old) => {
    const pack = old?.file ? old : { job: old?.job || crypto.randomUUID(), file, ready: false }
    return { result: pack, write: pack }
  })
export type PackInfo = { revision: string; filename: string; time: number }
export const packList = async () =>
  store<PackInfo[]>(IDBKeyRange.bound('ready:', 'ready:\uffff'), (rows) => ({
    result: rows.sort((a, b) => b.time - a.time),
  }))
export const confirmPack = (rev: string, pack: Pack, filename: string) =>
  store<Pack>('pack:' + rev, (old, table) => {
    if (old?.job !== pack.job) throw Error('storage')
    const ready = { ...pack, ready: true }
    table.put({ revision: rev, filename, time: Date.now() }, 'ready:' + rev)
    return { result: ready, write: ready }
  })
export const forgetPack = (rev: string, unfinishedOnly = false) =>
  store('pack:' + rev, (old, table) => {
    if (!old || (unfinishedOnly && old.ready)) return { result: false }
    table.delete('ready:' + rev)
    return { result: true, write: { job: old?.job, ready: false } }
  })

import { useEffect, useState, useRef } from 'react'
import { Copy, Plus, Trash2, FileArchive, History, Drum } from 'lucide-react'
import {
  access,
  keepKit,
  keepVersion,
  paidUse,
  shelf,
  useAccess,
  cachedPack,
  forgetPack,
  packList,
  type PackInfo,
  type Identity,
  type Library,
} from '@/lib/access'
import { catalog } from '@/lib/plans.mjs'
import { type Beat, hasWork } from '@/lib/beat'
import { Icon } from './ui'
import { Offer, type Reason } from './Plans'

type Props = {
  identity: Identity
  beat: Beat
  create: (duplicate: boolean) => void
  restore: (beat: Beat, identity?: Identity) => boolean
  apply: (beat: Beat) => void
  suggest: boolean
}
const warnings = {
  projects:
    'All ' +
    catalog.projects +
    ' project slots are in use. Back up a project and remove its versions to free a slot.',
  versions: 'All ' + catalog.versions + ' versions are saved. Remove a version to keep a different one.',
  kits: 'All ' + catalog.kits + ' custom kits are saved. Remove one before saving another.',
  same: 'This version is already saved.',
}
export function Projects({ beat, identity, create, restore, apply, suggest }: Props) {
  const [plan, setPlan] = useAccess()
  const [library, show] = useState<Library>({ projects: [], kits: [] })
  const [packs, list] = useState<PackInfo[]>([])
  const [message, say] = useState('')
  const [offer, prompt] = useState<Reason | undefined>(suggest ? 'version' : undefined)
  const [kitName, name] = useState('')
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    const refresh = () =>
      Promise.all([shelf().then(show), packList().then(list)]).catch(() =>
        say('Please allow local storage for versions and kits.'),
      )
    void refresh()
    window.addEventListener('focus', refresh)
    return () => {
      mounted.current = false
      window.removeEventListener('focus', refresh)
    }
  }, [])
  async function record(kind: 'version' | 'kit') {
    setBusy(true)
    say('')
    prompt(undefined)
    try {
      const grant = await access(kind)
      if (!mounted.current) return
      setPlan(grant)
      if (!grant.studio) {
        if (grant.unavailable) say('Could not verify Studio access. Your work is still here.')
        else prompt(kind)
        return
      }
      const result = kind === 'version' ? await keepVersion(identity, beat) : await keepKit(beat, kitName)
      show(result)
      say(kind === 'version' ? 'Version saved on this device.' : 'Kit saved on this device.')
      paidUse()
    } catch (e) {
      const key = e instanceof Error ? e.message : ''
      say(warnings[key] || 'Could not save locally. Check browser storage.')
    } finally {
      setBusy(false)
    }
  }
  async function remove(id: string, rev?: string) {
    if (!window.confirm('Remove this ' + (rev ? 'version' : 'kit') + ' from this browser?')) return
    try {
      show(
        await shelf((s) => {
          if (!rev) s.kits = s.kits.filter((k) => k.id !== id)
          else {
            const project = s.projects.find((p) => p.id === id)
            if (project) project.versions = project.versions.filter((v) => v.revision !== rev)
            s.projects = s.projects.filter((p) => p.versions.length)
          }
        }),
      )
      say('')
    } catch {
      say('Could not remove this item.')
    }
  }
  async function cached(info: PackInfo, remove = false) {
    try {
      if (remove) {
        if (!window.confirm('Remove this cached ZIP? Keep a downloaded backup before removing it.')) return
        await forgetPack(info.revision)
      } else {
        const pack = await cachedPack(info.revision)
        if (!pack?.ready) throw Error()
        const { save } = await import('@/lib/download')
        save(new Blob([pack.file], { type: 'application/zip' }), info.filename)
      }
      list(await packList())
    } catch {
      say('This pack could not be found in this browser.')
    }
  }
  async function recover(f: File) {
    try {
      setBusy(true)
      say('')
      const b = await (await import('@/lib/project-pack')).openPack(f)
      if (mounted.current && !restore(b))
        say('Could not protect your current draft. Make space before opening this pack.')
    } catch {
      say('Could not open this project pack. Choose an original beatmaker ZIP with its clips.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="vault">
      <div className="actions">
        <button disabled={busy} className="btn" onClick={() => create(false)}>
          <Plus />
          New project
        </button>
        <button disabled={busy} className="btn" onClick={() => create(true)}>
          <Copy />
          Duplicate project
        </button>
        <button disabled={busy} className="btn" onClick={() => file.current?.click()}>
          <FileArchive />
          Open pack
        </button>
        <input
          ref={file}
          hidden
          type="file"
          accept=".zip"
          aria-label="Project pack file"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void recover(f)
          }}
        />
      </div>
      <details open={suggest || undefined}>
        <summary>Versions &amp; kits · {plan.studio ? 'Studio' : 'Local library'}</summary>
        <small>
          {library.projects.length} / {catalog.projects} versioned projects · {catalog.versions} versions
          each. Beat bookmarks below stay separate.
        </small>
        <div className="actions">
          <button className="btn" disabled={busy || !hasWork(beat)} onClick={() => record('version')}>
            <History />
            Save version
          </button>
        </div>
        {library.projects.map((p) => (
          <div key={p.id}>
            {p.versions.map((v) => (
              <div className="saved-row" key={v.revision}>
                <button
                  disabled={busy}
                  onClick={() => restore(v.beat, { project: p.id, revision: v.revision })}
                >
                  <span>
                    Restore {v.beat.name}
                    <small>
                      {v.beat.bpm} BPM · {new Date(v.time).toLocaleString('en-US')}
                    </small>
                  </span>
                </button>
                <Icon title={'Remove version ' + v.beat.name} onClick={() => remove(p.id, v.revision)}>
                  <Trash2 />
                </Icon>
              </div>
            ))}
          </div>
        ))}
        <label>
          Kit name · {library.kits.length} / {catalog.kits}
          <input
            value={kitName}
            placeholder={beat.name}
            maxLength={48}
            onChange={(e) => name(e.target.value)}
          />
        </label>
        <button className="btn" disabled={busy} onClick={() => record('kit')}>
          <Drum />
          Save custom kit
        </button>
        <small>
          Stores the kit, six sound assignments and levels. Deleting a local clip also affects saved kits and
          versions.
        </small>
        {library.kits.map((k) => (
          <div key={k.id} className="saved-row">
            <button
              disabled={busy}
              onClick={() => apply({ ...beat, kit: k.kit, voices: k.voices, levels: k.levels })}
            >
              Use {k.name}
            </button>
            <Icon title={'Remove kit ' + k.name} onClick={() => remove(k.id)}>
              <Trash2 />
            </Icon>
          </div>
        ))}
      </details>
      {!!packs.length && (
        <details>
          <summary>Saved packs · {packs.length}</summary>
          <small>These ZIPs include private clips. Download a backup before clearing site data.</small>
          {packs.map((info) => (
            <div key={info.revision} className="saved-row">
              <button onClick={() => cached(info)}>
                <span>
                  Download {info.filename}
                  <small>{new Date(info.time).toLocaleString('en-US')}</small>
                </span>
              </button>
              <Icon title={'Remove cached ' + info.filename} onClick={() => cached(info, true)}>
                <Trash2 />
              </Icon>
            </div>
          ))}
        </details>
      )}
      {message && (
        <p className="vault-note" role="status">
          {message}
        </p>
      )}
      {!plan.loading && !plan.studio && offer && <Offer why={offer} />}
    </div>
  )
}

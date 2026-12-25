// The life of a crossing review on one phone: draft, reviewed, installed, withdrawn,
// replaced. Everything here is an isolated rehearsal. It has its own storage key and never
// touches the live group, repair cases or Live GPS.
//
// Rules: revisions only go up, an import is all or nothing, and equal identical records are
// harmless. A withdrawal is a stored record, and no file can undo it. Revision numbers alone
// cannot protect it, because two phones that edit apart both count up. Only a person on this
// phone can review the site again. A new record for the same place needs a new siteId.
// The checksum finds accidental damage. It says nothing about who made the file.
import {
  corridorId, geometryVersion, isReview, reviewErrors, reviewLimits, reviewStatus, siteSchema, type SiteReview,
} from './crossing.ts'
import { lookOf, lookSettings, settle, type Look } from './secondLook.ts'

export const packSchema = 'roadrelay.site-pack/1' as const
export const storeSchema = 'roadrelay.site-store/1' as const
export const storeKey = 'roadrelay:crossing-rehearsal:1'
export const maxPackBytes = 256 * 1024

export type SitePack = {
  schema: typeof packSchema
  purpose: 'rehearsal'
  corridorId: string
  geometryVersion: string
  exportedAtMs: number
  sites: SiteReview[]
  checksum: string
}
/** One record per site, sorted by siteId. A withdrawn record is kept as a marker. */
export type SiteStore = {
  schema: typeof storeSchema
  records: SiteReview[]
  draft: SiteReview | null
  /** Rehearsal-clock instant of the last accepted install, import or withdrawal. */
  lastSyncMs: number | null
  /** What later people saw at the place of the draft, in order. Never exported. */
  looks?: Look[]
  /** "siteId@revision" of records written here -> how many people agreed. A record from a file
   * is not listed, because a pack does not say who checked it. */
  people?: Record<string, 1 | 2>
}
export const emptyStore = (): SiteStore => ({ schema: storeSchema, records: [], draft: null, lastSyncMs: null })

const order = Object.keys({
  schema: 0, siteId: 0, corridorId: 0, geometryVersion: 0, revision: 0, direction: 0, fromM: 0, toM: 0,
  reason: 0, source: 0, state: 0, reviewedAtMs: 0, expiresAtMs: 0,
} satisfies Record<keyof SiteReview, 0>) as (keyof SiteReview)[]
/** Field order never matters for identity. */
export const canonical = (r: SiteReview) => JSON.stringify(order.map((k) => r[k]))
export const sameReview = (a: SiteReview, b: SiteReview) => canonical(a) === canonical(b)
const tidy = (r: SiteReview) => Object.fromEntries(order.map((k) => [k, r[k]])) as SiteReview

/** CRC-32 (IEEE). Accidental damage only, never proof of origin. */
export function crc32(text: string) {
  let crc = -1
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
  }
  return ((crc ^ -1) >>> 0).toString(16).padStart(8, '0')
}
const digest = (p: Omit<SitePack, 'checksum'>) =>
  crc32(JSON.stringify([p.schema, p.purpose, p.corridorId, p.geometryVersion, p.exportedAtMs, p.sites.map(canonical)]))

// ---------------------------------------------------------------- transitions
export type Refusal =
  | 'too-large' | 'not-json' | 'bad-pack' | 'checksum' | 'wrong-corridor' | 'wrong-geometry' | 'empty-pack'
  | 'too-many-sites' | 'duplicate-site' | 'invalid-review' | 'draft-in-pack' | 'future-review' | 'stale-revision'
  | 'people-disagree' | 'enough-looks' | 'invalid-look' | 'conflicting-revision' | 'withdrawn-here' | 'not-installed' | 'already-withdrawn' | 'expired-review' | 'revision-exhausted' | 'bad-clock'
export type Transition =
  | { ok: true; store: SiteStore; changed: string[]; unchanged: string[] }
  | { ok: false; reason: Refusal; siteId?: string; detail?: string[] }
const refuse = (reason: Refusal, siteId?: string, detail?: string[]): Transition =>
  ({ ok: false, reason, ...(siteId ? { siteId } : {}), ...(detail ? { detail } : {}) })
const goodClock = (now: number) => Number.isSafeInteger(now) && now > 0

/** Accept every record or none of them. */
export function ingest(store: SiteStore, sites: readonly unknown[], nowMs: number, from: 'file' | 'this-phone' = 'file'): Transition {
  if (!goodClock(nowMs)) return refuse('bad-clock')
  if (!sites.length) return refuse('empty-pack')
  if (sites.length > reviewLimits.maxSites) return refuse('too-many-sites')
  const records = new Map(store.records.map((r) => [r.siteId, r]))
  const seen = new Set<string>()
  const changed: string[] = []
  const unchanged: string[] = []
  for (const input of sites) {
    if (!isReview(input)) {
      const id = (input as { siteId?: unknown } | null)?.siteId
      return refuse('invalid-review', typeof id === 'string' ? id.slice(0, 64) : undefined, reviewErrors(input))
    }
    const { siteId } = input
    if (seen.has(siteId)) return refuse('duplicate-site', siteId)
    seen.add(siteId)
    if (input.state === 'draft') return refuse('draft-in-pack', siteId)
    // A withdrawal can only take a warning away, so a slow clock must not block it.
    if (input.state !== 'withdrawn' && input.reviewedAtMs > nowMs) return refuse('future-review', siteId)
    // The last revision number is kept for a withdrawal. Otherwise nothing could follow it.
    if (input.state !== 'withdrawn' && input.revision >= reviewLimits.maxRevision) return refuse('revision-exhausted', siteId)
    const held = records.get(siteId)
    if (held && input.revision < held.revision) return refuse('stale-revision', siteId)
    if (held && input.revision === held.revision) {
      if (!sameReview(held, input)) return refuse('conflicting-revision', siteId)
      unchanged.push(siteId)
      continue
    }
    if (from === 'file' && held?.state === 'withdrawn' && input.state !== 'withdrawn') return refuse('withdrawn-here', siteId)
    records.set(siteId, tidy(input))
    changed.push(siteId)
  }
  if (records.size > reviewLimits.maxSites) return refuse('too-many-sites')
  return {
    ok: true, changed, unchanged,
    store: {
      ...store,
      records: [...records.values()].sort((a, b) => (a.siteId < b.siteId ? -1 : 1)),
      lastSyncMs: nowMs,
    },
  }
}

export function saveDraft(store: SiteStore, draft: SiteReview): Transition {
  const errors = reviewErrors({ ...draft, state: 'draft' })
  if (errors.length) return refuse('invalid-review', undefined, errors)
  const next = tidy({ ...draft, state: 'draft' })
  // Another draft is another question, so earlier answers no longer count.
  const same = store.draft && sameReview({ ...store.draft, revision: 1 }, { ...next, revision: 1 })
  return { ok: true, store: { ...store, draft: next, looks: same ? store.looks : undefined }, changed: [draft.siteId], unchanged: [] }
}

const validLook = (x: unknown, draft: SiteReview): x is Look => {
  const l = x as Partial<Extract<Look, { sees: 'blocked' }>> | { sees: 'clear' } | null
  if (typeof l !== 'object' || l === null) return false
  if (l.sees === 'clear') return Object.keys(l).length === 1
  return l.sees === 'blocked' && Object.keys(l).length === 4 &&
    isReview({ ...draft, direction: l.direction, fromM: l.fromM, toM: l.toM })
}
/** A later person's answer about the place of the draft. */
export function addLook(store: SiteStore, look: Look): Transition {
  if (!store.draft) return refuse('not-installed')
  if (!validLook(look, store.draft)) return refuse('invalid-look')
  const looks = store.looks ?? []
  if (looks.length + 1 >= lookSettings.maxLooks || (looks.length && peopleSay(store)?.state !== 'waiting')) return refuse('enough-looks')
  return { ok: true, store: { ...store, looks: [...looks, look] }, changed: [store.draft.siteId], unchanged: [] }
}
/** What the draft and the later answers add up to. null without a draft. */
export const peopleSay = (store: SiteStore) => (store.draft ? settle([lookOf(store.draft), ...(store.looks ?? [])]) : null)
export const peopleKey = (r: Pick<SiteReview, 'siteId' | 'revision'>) => `${r.siteId}@${r.revision}`

/** The revision the next version of a site must carry. */
export const nextRevision = (store: SiteStore, siteId: string) =>
  (store.records.find((r) => r.siteId === siteId)?.revision ?? 0) + 1

/** Marks the saved draft as reviewed and installs it on this phone. Once a second person has
 * looked, only what two people agree on can be installed. */
export function installDraft(store: SiteStore, nowMs: number): Transition {
  if (!store.draft) return refuse('not-installed')
  const said = store.looks?.length ? peopleSay(store) : null
  if (said && said.state !== 'agreed') return refuse('people-disagree', store.draft.siteId)
  const { direction, fromM, toM } = said ? said.look : store.draft
  const review: SiteReview = { ...store.draft, direction, fromM, toM, state: 'reviewed', revision: nextRevision(store, store.draft.siteId) }
  if (review.revision >= reviewLimits.maxRevision) return refuse('revision-exhausted', review.siteId)
  if (nowMs >= review.expiresAtMs) return refuse('expired-review', review.siteId)
  const result = ingest(store, [review], nowMs, 'this-phone')
  if (!result.ok) return result
  const held = new Set(result.store.records.map(peopleKey))
  const people = Object.fromEntries(Object.entries(store.people ?? {}).filter(([k]) => held.has(k)))
  return { ...result, store: { ...result.store, draft: null, looks: undefined, people: { ...people, [peopleKey(review)]: said ? 2 : 1 } } }
}

/** A withdrawal is a newer revision, not a deletion. */
export function withdraw(store: SiteStore, siteId: string, nowMs: number): Transition {
  const held = store.records.find((r) => r.siteId === siteId)
  if (!held) return refuse('not-installed', siteId)
  if (held.state === 'withdrawn') return refuse('already-withdrawn', siteId)
  if (held.revision >= reviewLimits.maxRevision) return refuse('revision-exhausted', siteId)
  return ingest(store, [{ ...held, state: 'withdrawn', revision: held.revision + 1 }], nowMs)
}

// ---------------------------------------------------------------- files
export function exportPack(store: SiteStore, nowMs: number): SitePack {
  const body = {
    schema: packSchema, purpose: 'rehearsal' as const, corridorId, geometryVersion, exportedAtMs: nowMs,
    sites: store.records.map(tidy),
  }
  return { ...body, checksum: digest(body) }
}

export function parsePack(text: string): { ok: true; pack: SitePack } | Extract<Transition, { ok: false }> {
  const fail = (reason: Refusal, detail?: string[]) => refuse(reason, undefined, detail) as Extract<Transition, { ok: false }>
  if (text.length > maxPackBytes || new TextEncoder().encode(text).length > maxPackBytes) return fail('too-large')
  let p: Partial<SitePack> | null
  try {
    p = JSON.parse(text)
  } catch {
    return fail('not-json')
  }
  if (typeof p !== 'object' || p === null || Array.isArray(p) || p.schema !== packSchema || p.purpose !== 'rehearsal') return fail('bad-pack')
  const allowed = ['schema', 'purpose', 'corridorId', 'geometryVersion', 'exportedAtMs', 'sites', 'checksum']
  if (Object.keys(p).some((k) => !allowed.includes(k)) || !Array.isArray(p.sites) || !goodClock(p.exportedAtMs as number)) return fail('bad-pack')
  if (p.corridorId !== corridorId) return fail('wrong-corridor')
  if (p.geometryVersion !== geometryVersion) return fail('wrong-geometry')
  if (!p.sites.length) return fail('empty-pack')
  if (p.sites.length > reviewLimits.maxSites) return fail('too-many-sites')
  const bad = p.sites.find((s) => !isReview(s))
  if (bad !== undefined) return fail('invalid-review', reviewErrors(bad))
  if (p.checksum !== digest(p as SitePack)) return fail('checksum')
  return { ok: true, pack: p as SitePack }
}

export function importPack(store: SiteStore, text: string, nowMs: number): Transition {
  const parsed = parsePack(text)
  return parsed.ok ? ingest(store, parsed.pack.sites, nowMs) : parsed
}

// ---------------------------------------------------------------- persistence
function validStore(x: unknown): x is SiteStore {
  const s = x as SiteStore | null
  return (
    typeof s === 'object' && s !== null && s.schema === storeSchema && Array.isArray(s.records) &&
    s.records.length <= reviewLimits.maxSites &&
    s.records.every((r) => isReview(r) && r.state !== 'draft') &&
    new Set(s.records.map((r) => r.siteId)).size === s.records.length &&
    (s.draft === null || (isReview(s.draft) && s.draft.state === 'draft')) &&
    (s.lastSyncMs === null || goodClock(s.lastSyncMs)) &&
    (s.looks === undefined || (Array.isArray(s.looks) && s.looks.length < lookSettings.maxLooks && s.draft !== null &&
      s.looks.every((l) => validLook(l, s.draft as SiteReview)))) &&
    (s.people === undefined || (typeof s.people === 'object' && s.people !== null && !Array.isArray(s.people) &&
      Object.values(s.people).every((n) => n === 1 || n === 2)))
  )
}
export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export type Loaded = {
  store: SiteStore
  /** recovered: the main copy was damaged and the mirror was used.
   *  corrupt: nothing readable was left, so no review is installed. */
  status: 'empty' | 'ready' | 'recovered' | 'corrupt' | 'unavailable'
}
export type Saved =
  | { ok: true; store: SiteStore; changed: string[]; unchanged: string[] }
  /** storage-corrupt: both copies are damaged, so withdrawals may have been lost. An old pack
   * could then bring a withdrawn review back. Nothing is written until reset() is called. */
  | { ok: false; reason: Refusal | 'storage-unavailable' | 'storage-corrupt' | 'write-failed'; store: SiteStore; siteId?: string; detail?: string[] }

/** All writes go through commit(): read the newest copy, apply one transition to it, write
 * it, read it back. The previous version stays in place when any step fails. The mirror is
 * written before the main copy, so it is never the older one. An older mirror could bring
 * back a withdrawn review, and a missing one could lose everything in a cut-off write. */
export function createRepository(getStorage: () => StorageLike, key = storeKey) {
  const mirror = `${key}:mirror`
  const read = (raw: string | null): SiteStore | null => {
    if (raw === null) return null
    try {
      const value = JSON.parse(raw)
      return validStore(value) ? value : null
    } catch {
      return null
    }
  }
  function load(): Loaded {
    try {
      const storage = getStorage()
      const raw = storage.getItem(key)
      const main = read(raw)
      if (main) return { store: main, status: 'ready' }
      const second = storage.getItem(mirror)
      const copy = read(second)
      if (copy) return { store: copy, status: 'recovered' }
      return { store: emptyStore(), status: raw === null && second === null ? 'empty' : 'corrupt' }
    } catch {
      return { store: emptyStore(), status: 'unavailable' }
    }
  }
  function commitNow(change: (current: SiteStore) => Transition): Saved {
    const before = load()
    if (before.status === 'unavailable') return { ok: false, reason: 'storage-unavailable', store: before.store }
    if (before.status === 'corrupt') return { ok: false, reason: 'storage-corrupt', store: before.store }
    const result = change(before.store)
    if (!result.ok) return { ...result, store: before.store }
    const raw = JSON.stringify(result.store)
    const old = before.status === 'empty' ? null : JSON.stringify(before.store)
    try {
      const storage = getStorage()
      const put = (at: string, value: string) => {
        storage.setItem(at, value)
        if (storage.getItem(at) !== value) throw Error('Write not kept')
      }
      const mirrored = (value: string) => {
        try {
          put(mirror, value)
        } catch {
          // No room for a second copy. None is safer than an outdated one.
          storage.removeItem(mirror)
        }
      }
      // The mirror is the only good copy here. Repair the main copy before touching it.
      if (before.status === 'recovered') put(key, old as string)
      mirrored(raw)
      try {
        try {
          put(key, raw)
        } catch {
          // The second copy may be what fills the disk. The main copy matters more.
          storage.removeItem(mirror)
          put(key, raw)
          mirrored(raw)
        }
      } catch (error) {
        if (old === null) {
          storage.removeItem(mirror)
          storage.removeItem(key)
        } else {
          if (storage.getItem(key) !== old) storage.setItem(key, old)
          mirrored(old)
        }
        throw error
      }
      return { ok: true, store: result.store, changed: result.changed, unchanged: result.unchanged }
    } catch {
      return { ok: false, reason: 'write-failed', store: load().store }
    }
  }
  /** Serialised across tabs where the browser has Web Locks. */
  async function commit(change: (current: SiteStore) => Transition): Promise<Saved> {
    const locks = globalThis.navigator?.locks
    return locks ? locks.request(key, async () => commitNow(change)) : commitNow(change)
  }
  function reset() {
    try {
      const storage = getStorage()
      storage.removeItem(mirror)
      storage.removeItem(key)
      return true
    } catch {
      return false
    }
  }
  return { load, commit, commitNow, reset, key }
}

/** Counts for the pack panel. "Unavailable update" is a fact about being offline: a phone
 * cannot know about a withdrawal it has not received. */
export const describe = (store: SiteStore, nowMs: number) =>
  store.records.map((r) => ({ siteId: r.siteId, revision: r.revision, status: reviewStatus(r, nowMs), expiresAtMs: r.expiresAtMs }))
export const draftFrom = (site: SiteReview, store: SiteStore): SiteReview => ({
  ...site, schema: siteSchema, state: 'draft', revision: nextRevision(store, site.siteId),
})

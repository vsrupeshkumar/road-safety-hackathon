import { useSyncExternalStore } from 'react'

// Signing in is optional. Riding, the relay and every other page work as a guest. An account
// only adds saved history that follows a rider to another phone.
export type User = { id: number; email: string; name: string; created: number }
export type Kind = 'trip' | 'evidence' | 'case' | 'procedure'
export type Entry = {
  id: string
  kind: Kind
  at: number
  title: string
  body: Record<string, unknown>
}
// loading: asking the server. guest: not signed in. in: signed in. offline: cannot reach the
// server right now. unavailable: this copy of the app has no accounts server behind it.
export type Status = 'loading' | 'guest' | 'in' | 'offline' | 'unavailable'
export type Snapshot = { status: Status; user: User | null; waiting: number }
export type Outcome = { ok: true } | { ok: false; error: string; retry?: number }

const outboxKey = 'roadrelay:outbox:1'
const outboxMax = 100

function readOutbox(): Entry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(outboxKey) ?? '[]')
    return Array.isArray(raw) ? raw.slice(0, outboxMax) : []
  } catch {
    return []
  }
}
function writeOutbox(items: Entry[]) {
  try {
    localStorage.setItem(outboxKey, JSON.stringify(items.slice(0, outboxMax)))
  } catch {
    /* Waiting entries stay in memory only. */
  }
}

let outbox: Entry[] = readOutbox()
let snap: Snapshot = { status: 'loading', user: null, waiting: outbox.length }
const listeners = new Set<() => void>()
const set = (next: Partial<Snapshot>) => {
  snap = { ...snap, ...next, waiting: outbox.length }
  for (const l of listeners) l()
}

class Offline extends Error {}
async function call(method: string, path: string, body?: unknown) {
  let res: Response
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new Offline('offline')
  }
  let data: Record<string, unknown> | null = null
  try {
    data = (await res.json()) as Record<string, unknown>
  } catch {
    data = null
  }
  return { status: res.status, data, retry: Number(res.headers.get('Retry-After')) || undefined }
}
const message = (data: Record<string, unknown> | null, fallback: string) =>
  typeof data?.error === 'string' ? data.error : fallback

export async function refresh() {
  try {
    const { status, data } = await call('GET', '/api/auth/me')
    // A static host answers with a page or a 404, not our JSON.
    if (status !== 200 || !data || !('user' in data))
      return set({ status: 'unavailable', user: null })
    const user = (data.user as User | null) ?? null
    set({ status: user ? 'in' : 'guest', user })
    if (user) void flush()
  } catch {
    // Keep who was signed in, so saves made now wait in the outbox for them.
    set({ status: 'offline' })
  }
}

export async function register(input: {
  name: string
  email: string
  password: string
  consent: boolean
}): Promise<Outcome> {
  return enter('/api/auth/register', input)
}
export async function login(email: string, password: string): Promise<Outcome> {
  return enter('/api/auth/login', { email, password })
}
async function enter(path: string, body: unknown): Promise<Outcome> {
  try {
    const { status, data, retry } = await call('POST', path, body)
    if (status === 200 || status === 201) {
      set({ status: 'in', user: (data?.user as User) ?? null })
      void flush()
      return { ok: true }
    }
    if (status === 429)
      return {
        ok: false,
        error: `Too many tries. Wait ${Math.ceil((retry ?? 60) / 60)} minute(s) and try again.`,
        retry,
      }
    if (status === 404 || status === 405)
      return { ok: false, error: 'Accounts need the RoadRelay server. This copy has none.' }
    return { ok: false, error: message(data, 'Could not sign in. Try again.') }
  } catch {
    return { ok: false, error: 'No connection. Try again when you are online.' }
  }
}

export async function logout() {
  try {
    await call('POST', '/api/auth/logout', {})
  } catch {
    /* The cookie is cleared by the server. If we cannot reach it, the session ends on expiry. */
  }
  // Anything still waiting belongs to the person who just left. It must not go up under the next one.
  outbox = []
  writeOutbox(outbox)
  set({ status: 'guest', user: null })
}

// Saves one history entry. Offline, it waits in the outbox and goes up later.
export async function save(entry: Entry): Promise<'saved' | 'waiting' | 'guest' | 'refused'> {
  // Never queue for someone who is not signed in: it would upload under whoever signs in next.
  if (!snap.user) return 'guest'
  try {
    const { status } = await call('POST', '/api/history', entry)
    if (status === 200 || status === 201) return 'saved'
    if (status === 401) {
      set({ status: 'guest', user: null })
      return 'guest'
    }
    return 'refused'
  } catch {
    outbox = [...outbox.filter((e) => e.id !== entry.id), entry].slice(-outboxMax)
    writeOutbox(outbox)
    set({ status: 'offline' })
    return 'waiting'
  }
}

let flushing = false
let retry: ReturnType<typeof setTimeout> | undefined
let tries = 0
// Gives up after a few tries. The next sign-in, page load or "online" event starts it again.
function later() {
  if (retry || !outbox.length || tries >= 5) return
  retry = setTimeout(
    () => {
      retry = undefined
      void flush()
    },
    Math.min(30000, 2000 * 2 ** tries++),
  )
}
async function flush() {
  if (flushing || !outbox.length) return
  flushing = true
  try {
    for (const entry of [...outbox]) {
      const { status } = await call('POST', '/api/history', entry)
      if (status === 401) break
      // Busy or broken on the server's side: keep the entry and try again soon.
      if (status === 408 || status === 429 || status >= 500) {
        later()
        break
      }
      // Saved, already there, or something the server will never accept: stop retrying it.
      outbox = outbox.filter((e) => e.id !== entry.id)
      writeOutbox(outbox)
      tries = 0
      set({})
    }
  } catch {
    // The network dropped mid-way. The entries stay in the outbox.
    later()
  } finally {
    flushing = false
  }
}

export async function list(opts: { kind?: Kind; before?: Entry } = {}) {
  const q = new URLSearchParams({ limit: '20' })
  if (opts.kind) q.set('kind', opts.kind)
  if (opts.before) {
    q.set('before', String(opts.before.at))
    q.set('beforeId', opts.before.id)
  }
  const { status, data } = await call('GET', `/api/history?${q}`)
  if (status !== 200 || !data) throw new Error(message(data, 'Could not load history.'))
  return { items: data.items as Entry[], more: data.more === true }
}
export async function remove(id: string) {
  await call('DELETE', `/api/history/${encodeURIComponent(id)}`)
}
export async function clearHistory() {
  const { data } = await call('DELETE', '/api/history')
  return Number(data?.deleted ?? 0)
}
export async function exportData() {
  const { status, data } = await call('GET', '/api/account/export')
  if (status !== 200) throw new Error(message(data, 'Could not export.'))
  return JSON.stringify(data, null, 2)
}
export async function deleteAccount(password: string): Promise<Outcome> {
  try {
    const { status, data } = await call('DELETE', '/api/account', { password })
    if (status === 200) {
      outbox = []
      writeOutbox(outbox)
      set({ status: 'guest', user: null })
      return { ok: true }
    }
    return { ok: false, error: message(data, 'Could not delete the account.') }
  } catch {
    return { ok: false, error: 'No connection. Try again when you are online.' }
  }
}

if (typeof window !== 'undefined') {
  addEventListener('online', () => void refresh())
  void refresh()
}

export function useAccount(): Snapshot {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => snap,
    () => snap,
  )
}

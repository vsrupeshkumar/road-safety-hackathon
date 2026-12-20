import { boundarySplits } from './cluster.ts'
import {
  profile,
  validId,
  validSpot,
  validVote,
  voteFresh,
  voteLifetime,
  voteSkew,
  type Vote,
} from './transfer.ts'
import { cityWeather, validWeather } from './weather.mjs'
import { useEffect, useState, useCallback, useRef } from 'react'
import type { Kind, Hazard } from './engine.ts'
import { lengthM } from './route.ts'
const key = 'roadrelay:group:1'
const newId = () => crypto.randomUUID().replaceAll('-', '')
type Entry = { segment: number; kind: Kind; oldest: number; latest: number; count: number }
type Group = {
  room: string
  device: string
  queue: Vote[]
  entries: Entry[]
  last: number
  received?: number
}
export function invitation(input: string) {
  const code = input.trim().split('#ride=').at(-1) ?? ''
  return validId(code) ? code : ''
}
const timestamp = (at: number) => Number.isSafeInteger(at) && at > 0 && at <= 8640000000000000
function validEntry(entry: Entry, now: number) {
  return (
    validSpot(entry) &&
    Number.isSafeInteger(entry.count) &&
    entry.count > 0 &&
    timestamp(entry.oldest) &&
    entry.oldest > now - voteLifetime &&
    timestamp(entry.latest) &&
    entry.oldest <= entry.latest &&
    entry.latest <= now
  )
}
function voteKey(v: Vote, device: string) {
  return `${v.segment}:${v.kind}:${v.source ?? device}`
}
function restore(): Group | null {
  try {
    const group = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (!validId(group?.room) || !validId(group.device)) return null
    const now = Date.now()
    const votes = new Map<string, Vote>()
    if (Array.isArray(group.queue)) {
      for (const vote of group.queue) {
        if (!validVote(vote, now)) continue
        const id = voteKey(vote, group.device)
        if (vote.at > (votes.get(id)?.at ?? 0)) votes.set(id, vote)
      }
    }
    const last = timestamp(group.last) ? group.last : 0
    const received = timestamp(group.received) ? group.received : last
    const entries =
      Array.isArray(group.entries) && received <= now
        ? group.entries.filter(
            (entry: Entry) =>
              validEntry(entry, last) && entry.oldest > last + (now - received) - voteLifetime,
          )
        : []
    return {
      room: group.room,
      device: group.device,
      queue: [...votes.values()],
      entries,
      last,
      received,
    }
  } catch {
    return null
  }
}
export function useRelay(offline: boolean, now: number) {
  const [group, set] = useState(restore)
  const [saved, save] = useState(true)
  const [status, show] = useState('')
  const [note, tell] = useState('')
  const room = group?.room,
    device = group?.device,
    report = group?.queue[0]
  useEffect(() => {
    try {
      if (group) localStorage.setItem(key, JSON.stringify(group))
      else localStorage.removeItem(key)
      save(true)
    } catch {
      save(false)
    }
  }, [group])
  const expired = group?.queue.some((v) => !voteFresh(v.at, now))
  useEffect(() => {
    if (!room || !device) return
    if (expired) {
      set((g) => g && { ...g, queue: g.queue.filter((v) => voteFresh(v.at, Date.now())) })
      tell('Unsent report expired or phone clock changed.')
      return
    }
    if (offline) {
      show('')
      return
    }
    const cancel = new AbortController()
    let timer: number,
      inFlight = false
    async function sync() {
      if (document.hidden || cancel.signal.aborted || inFlight) return
      inFlight = true
      try {
        const response = await fetch('./api/relay', {
          method: 'POST',
          signal: AbortSignal.any([cancel.signal, AbortSignal.timeout(6500)]),
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            room,
            device: report?.source ?? device,
            report: report ? { segment: report.segment, kind: report.kind, at: report.at } : null,
          }),
        })
        const data = await response.json()
        if (cancel.signal.aborted) return
        if (
          report &&
          ((response.status === 410 && data.error === 'Report expired') ||
            (response.status === 422 && data.error === 'Invalid report'))
        ) {
          set((g) =>
            g?.room === room && g?.queue[0] === report ? { ...g, queue: g.queue.slice(1) } : g,
          )
          tell('Report rejected. Check your phone clock and report again.')
          return
        }
        if (
          !response.ok ||
          data.ack !== (report?.at ?? null) ||
          !timestamp(data.now) ||
          !Array.isArray(data.groups) ||
          !data.groups.every((entry: Entry) => validEntry(entry, data.now)) ||
          (report &&
            (!voteFresh(report.at, data.now) ||
              !data.groups.some(
                (entry: Entry) =>
                  entry.segment === report.segment &&
                  entry.kind === report.kind &&
                  // A retry retains the first server observation, even for a fast sender clock.
                  entry.latest >= report.at - voteSkew,
              )))
        )
          throw Error()
        const received = Date.now()
        set((g) =>
          g && g.room === room && g.queue[0] === report
            ? {
                ...g,
                entries: data.groups,
                last: data.now,
                received,
                queue: report ? g.queue.slice(1) : g.queue,
              }
            : g,
        )
        show('Connected')
        if (report) tell('Report received by group server.')
      } catch {
        if (cancel.signal.aborted) return
        show('Reconnecting')
      }
      inFlight = false
      timer = window.setTimeout(sync, 5000)
    }
    function visibility() {
      clearTimeout(timer)
      if (!document.hidden) sync()
    }
    document.addEventListener('visibilitychange', visibility)
    sync()
    return () => {
      cancel.abort()
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [room, device, report, offline, expired])
  async function join(input?: string) {
    if (group || (input !== undefined && !validId(input))) return false
    if (!globalThis.crypto?.subtle || !crypto.randomUUID) {
      tell('Group sharing needs HTTPS or localhost.')
      return false
    }
    try {
      const code = input ?? newId()
      let seed = newId()
      try {
        const stored = localStorage.getItem('roadrelay:seed')
        if (validId(stored)) seed = stored
        else localStorage.setItem('roadrelay:seed', seed)
      } catch {
        /* Ephemeral when storage fails. */
      }
      const device = await profile(code, seed)
      set((g) => g ?? { room: code, device, last: 0, queue: [], entries: [] })
    } catch {
      tell('Could not create a group identity on this device.')
      return false
    }
    show('')
    tell('')
    return true
  }
  function leave() {
    set(null)
    tell('')
    show('')
  }
  // observedAt is when the hazard was seen or felt. A bump reviewed 14 minutes
  // later keeps its true age and expires on schedule; it never becomes fresh.
  function submit(kind: Kind, m: number, observedAt = Date.now()) {
    const segment = Math.min(Math.ceil(lengthM / 50) - 1, Math.floor(m / 50))
    const vote = { segment, kind, at: Math.min(observedAt, Date.now()) }
    enqueue(vote)
  }
  function enqueue(vote: Vote) {
    if (!group || !validVote(vote, Date.now())) {
      tell('Report unavailable. Check its age and your phone clock.')
      return
    }
    const id = voteKey(vote, group.device)
    set((g) => {
      if (!g || g.room !== group.room) return g
      const i = g.queue.findIndex((v) => voteKey(v, g.device) === id)
      if (i === -1) return { ...g, queue: [...g.queue, vote] }
      if (g.queue[i].at >= vote.at) return g
      const queue = [...g.queue]
      queue[i] = vote
      return { ...g, queue }
    })
    tell('Latest report queued on this device.')
  }
  // Age aggregates on the server timeline even when the phone clock differs.
  // Drop a whole cluster when its oldest vote expires, or after clock rollback.
  const elapsed = now - (group?.received ?? now)
  const serverNow = (group?.last ?? 0) + Math.max(0, elapsed)
  // React's wall-clock tick can predate the network response by one second.
  const active = (group?.entries ?? []).filter(
    (e) => elapsed > -2000 && e.oldest > serverNow - voteLifetime,
  )
  useEffect(() => {
    if (group && active.length !== group.entries.length) {
      set((g) => (g === group ? { ...g, entries: active } : g))
    }
  }, [group, active])
  const spots: Hazard[] = active.map((e) => ({
    m: Math.min(lengthM, e.segment * 50 + 25),
    key: `${e.segment}-${e.kind}`,
    count: e.count,
    kind: e.kind,
    confirmed: e.count >= 3,
    last: e.latest,
  }))
  return {
    group,
    spots,
    submit,
    enqueue,
    join,
    leave,
    saved,
    note,
    status: offline ? 'Offline' : status || 'Connecting',
    /** Milliseconds since the last group reply, or null before the first one. */
    age: group?.received ? Math.max(0, now - group.received) : null,
    /** Adjacent unconfirmed segments that together reach quorum: maybe one hazard on an edge. */
    splits: boundarySplits(active),
  }
}
type Conditions = { at: number; temp: number; rain: number; wind: number; code: number }
const weatherKey = 'roadrelay:weather'
export function useWeather(offline: boolean) {
  const [data, update] = useState<Conditions | undefined>(() => {
    try {
      const value = JSON.parse(localStorage.getItem(weatherKey) ?? 'null')
      if (validWeather(value)) return value
    } catch {
      /* Start without a reading. */
    }
  })
  const [cached, cache] = useState(true)
  const [feedback, notify] = useState('')
  const latest = useRef(data?.at ?? 0)
  const saveReading = useCallback((value: Conditions, saved: boolean) => {
    if (value.at < latest.current) return
    latest.current = value.at
    update(value)
    cache(saved)
    try {
      localStorage.setItem(weatherKey, JSON.stringify(value))
    } catch {
      /* Use in memory. */
    }
  }, [])
  async function direct() {
    if (offline) return
    notify('Refreshing…')
    try {
      const reading = await cityWeather()
      saveReading(reading, false)
      notify(reading.at < latest.current ? 'Keeping the newer reading.' : 'Weather checked.')
    } catch {
      notify('Refresh failed. Check your connection.')
    }
  }
  useEffect(() => {
    if (offline) {
      cache(true)
      return
    }
    const abort = new AbortController()
    async function refresh() {
      try {
        const response = await fetch('./api/weather', {
          signal: AbortSignal.any([abort.signal, AbortSignal.timeout(8000)]),
        })
        if (!response.ok) throw Error()
        const value = await response.json()
        if (abort.signal.aborted) return
        if (!validWeather(value)) throw Error()
        saveReading(value, Boolean(value.saved))
      } catch {
        if (!abort.signal.aborted) cache(true)
      }
    }
    refresh()
    const timer = setInterval(refresh, 600000)
    return () => {
      abort.abort()
      clearInterval(timer)
    }
  }, [offline, saveReading])
  return {
    data,
    offline,
    direct,
    feedback,
    cached: cached || offline || Boolean(data && Date.now() - data.at > 1800000),
  }
}

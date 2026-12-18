import { profile, type Vote } from './transfer.ts'
import { cityWeather } from './weather.mjs'
import { useEffect, useState, useCallback, useRef } from 'react'
import { kinds, type Kind, type Hazard } from './engine.ts'
import { lengthM } from './route.ts'
const ttl = 900000
const key = 'roadrelay:group:1'
const newId = () => crypto.randomUUID().replaceAll('-', '')
const valid = (value: string) => /^[a-f0-9]{32}$/.test(value)
type Entry = { segment: number; kind: Kind; oldest: number; latest: number; count: number }
type Group = { room: string; device: string; queue: Vote[]; entries: Entry[]; last: number }
export function invitation(input: string) {
  const code = input.trim().split('#ride=').at(-1) ?? ''
  return valid(code) ? code : ''
}
function restore(): Group | null {
  try {
    const group = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (
      group &&
      valid(group.room) &&
      valid(group.device) &&
      Array.isArray(group.queue) &&
      Array.isArray(group.entries)
    )
      return group
  } catch {
    /* No stored ride. */
  }
  return null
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
  const expired = group?.queue.some((v) => v.at <= now - ttl)
  useEffect(() => {
    if (!room || !device) return
    if (expired) {
      set((g) => g && { ...g, queue: g.queue.filter((v) => v.at > Date.now() - ttl) })
      tell('Unsent report expired after 15 minutes.')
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
        if (cancel.signal.aborted) return
        if (report && [410, 422].includes(response.status)) {
          set((g) => g && { ...g, queue: g.queue.slice(1) })
          tell('Report rejected. Check your phone clock and report again.')
          return
        }
        if (!response.ok) throw Error()
        const data = await response.json()
        if (cancel.signal.aborted) return
        if (
          data.ack !== (report?.at ?? null) ||
          !Array.isArray(data.groups) ||
          !Number.isSafeInteger(data.now)
        )
          throw Error()
        set((g) =>
          g && g.room === room
            ? {
                ...g,
                entries: data.groups,
                last: data.now,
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
  async function join(code = newId()) {
    if (!valid(code) || group) return
    let seed = newId()
    try {
      const stored = localStorage.getItem('roadrelay:seed')
      if (stored && valid(stored)) seed = stored
      else localStorage.setItem('roadrelay:seed', seed)
    } catch {
      /* Ephemeral when storage fails. */
    }
    set({ room: code, device: await profile(code, seed), last: 0, queue: [], entries: [] })
    show('')
    tell('')
  }
  function leave() {
    set(null)
    tell('')
    show('')
  }
  function submit(kind: Kind, m: number) {
    const segment = Math.min(Math.ceil(lengthM / 50) - 1, Math.floor(m / 50))
    const vote = { segment, kind, at: Date.now() }
    enqueue(vote)
  }
  function enqueue(vote: Vote) {
    set((g) => {
      if (
        !g ||
        g.queue.some(
          (v) =>
            v.segment === vote.segment &&
            v.kind === vote.kind &&
            (v.source ?? g.device) === (vote.source ?? g.device),
        )
      )
        return g
      return { ...g, queue: [...g.queue, vote] }
    })
    tell('Report queued on this device.')
  }
  // Without a fresh count, drop a whole cluster as soon as its oldest vote expires.
  const spots: Hazard[] = (group?.entries ?? [])
    .filter((e) => kinds.includes(e.kind) && e.oldest > now - ttl)
    .map((e) => ({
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
  }
}
type Conditions = { at: number; temp: number; rain: number; wind: number; code: number }
const weatherKey = 'roadrelay:weather'
export function useWeather(offline: boolean) {
  const [data, update] = useState<Conditions | undefined>(() => {
    try {
      const value = JSON.parse(localStorage.getItem(weatherKey) ?? 'null')
      if (
        value &&
        [value.at, value.temp, value.rain, value.wind, value.code].every(Number.isFinite)
      )
        return value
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
        if (![value.at, value.temp, value.rain, value.wind, value.code].every(Number.isFinite))
          throw Error()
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

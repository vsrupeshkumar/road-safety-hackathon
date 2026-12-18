import { useEffect, useState, useCallback, useRef } from 'react'
import { initial, step, type Ride, type Action } from './engine.ts'

const storageKey = 'roadrelay:ride:1'
function restore() {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw) {
      const ride: Ride = JSON.parse(raw)
      if (
        Array.isArray(ride.cases) &&
        Array.isArray(ride.logs) &&
        Array.isArray(ride.reports) &&
        Number.isFinite(ride.m)
      ) {
        return step({ ...ride, playing: false }, { type: 'tick', seconds: 0 }, Date.now())
      }
    }
  } catch {
    /* Storage may be disabled. The UI reports save failure. */
  }
  return initial(Date.now())
}
export function useRide() {
  const [ride, setRide] = useState(restore)
  const [saved, setSaved] = useState(true)
  const [online, setOnline] = useState(navigator.onLine)
  const [ready, setReady] = useState(false)
  const [retry, setRetry] = useState(false)
  const [now, setNow] = useState(Date.now)
  const current = useRef(ride)
  const send = useCallback((action: Action) => {
    const next = step(current.current, action, Date.now())
    if (next === current.current) return
    current.current = next
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setSaved(true)
    } catch {
      setSaved(false)
    }
    setRide(next)
  }, [])
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    if ('serviceWorker' in navigator && import.meta.env.PROD) {
      navigator.serviceWorker
        .register('./sw.js')
        .then(() => navigator.serviceWorker.ready)
        .then(() => setReady(true))
        .catch(() => setReady(false))
    }
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  useEffect(() => {
    let prev = performance.now()
    const timer = setInterval(
      () => {
        const t = performance.now()
        setNow(Date.now())
        send({ type: 'tick', seconds: Math.min(1, (t - prev) / 1000) })
        prev = t
      },
      ride.playing || ride.check ? 200 : 1000,
    )
    return () => clearInterval(timer)
  }, [send, ride.playing, ride.check])

  const offline = ride.offline || !online
  const pending = ride.cases.filter((c) => !c.received)
  const packet = pending.at(-1)?.packet
  useEffect(() => {
    if (offline || !packet) return
    let timer: number,
      disposed = false
    const cancel = new AbortController()
    async function sync() {
      try {
        const res = await fetch('./api/drills', {
          method: 'POST',
          signal: AbortSignal.any([cancel.signal, AbortSignal.timeout(5000)]),
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(packet),
        })
        if (!res.ok) throw Error('Handoff unavailable')
        const receipt = await res.json()
        if (receipt.id !== packet?.id || receipt.received !== true) throw Error('Invalid receipt')
        if (!disposed) {
          setRetry(false)
          send({ type: 'ack', id: receipt.id })
        }
      } catch {
        if (!disposed) {
          setRetry(true)
          timer = window.setTimeout(sync, 8000)
        }
      }
    }
    sync()
    return () => {
      disposed = true
      clearTimeout(timer)
      cancel.abort()
    }
  }, [send, offline, packet])
  return { ride, send, online, ready, retry, offline, pending, saved, now }
}

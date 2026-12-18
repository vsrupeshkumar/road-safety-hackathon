import { useEffect, useState, useCallback, useRef } from 'react'
import { initial, step, type Ride, type Action } from './engine.ts'
import { recoverRide, storageKey } from './rideStorage.ts'
import { useHandoffs } from './useHandoffs.ts'

function load() {
  try {
    return recoverRide(localStorage.getItem(storageKey), Date.now())
  } catch {
    return { ride: initial(Date.now()), repaired: false }
  }
}

function useOfflinePack() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return
    const worker = navigator.serviceWorker
    let disposed = false
    let close = () => {}
    async function check() {
      try {
        const registration = await worker.ready
        if (disposed) return
        close()
        const channel = new MessageChannel()
        function finish(value: boolean) {
          close()
          setReady(value)
        }
        const timer = window.setTimeout(() => finish(false), 8000)
        close = () => {
          window.clearTimeout(timer)
          channel.port1.close()
        }
        channel.port1.onmessage = (event) => finish(event.data?.ready === true)
        registration.active?.postMessage({ type: 'roadrelay:check' }, [channel.port2])
      } catch {
        if (!disposed) setReady(false)
      }
    }
    worker
      .register('./sw.js')
      .then(check)
      .catch(() => setReady(false))
    worker.addEventListener('controllerchange', check)
    window.addEventListener('online', check)
    window.addEventListener('offline', check)
    return () => {
      disposed = true
      close()
      worker.removeEventListener('controllerchange', check)
      window.removeEventListener('online', check)
      window.removeEventListener('offline', check)
    }
  }, [])
  return ready
}

export function useRide() {
  const [snapshot] = useState(load)
  const [ride, setRide] = useState(snapshot.ride)
  const [saved, setSaved] = useState(true)
  const [online, setOnline] = useState(navigator.onLine)
  const ready = useOfflinePack()
  const [now, setNow] = useState(Date.now)
  const current = useRef(ride)
  const save = useCallback((next: Ride) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setSaved(true)
    } catch {
      setSaved(false)
    }
  }, [])
  const send = useCallback(
    (action: Action) => {
      const next = step(current.current, action, Date.now())
      if (next === current.current) return current.current
      current.current = next
      save(next)
      setRide(next)
      return next
    },
    [save],
  )
  useEffect(() => {
    save(current.current)
    const update = () => setOnline(navigator.onLine)
    function refresh(event: StorageEvent) {
      if (event.key !== storageKey && event.key !== null) return
      // A passive tab mirrors the newest snapshot without continuing its timer.
      const restored = load()
      current.current = restored.ride
      setRide(restored.ride)
    }
    window.addEventListener('storage', refresh)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('storage', refresh)
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [save])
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
  const queue = useHandoffs(ride.cases, offline, send)
  return { ride, send, online, ready, offline, saved, now, repaired: snapshot.repaired, ...queue }
}

import { useEffect, useState } from 'react'
import type { Action, Case } from './engine.ts'

type Failure = { attempts: number; next: number }
const permanent = new Set([400, 409, 413, 422])

// Only one upload at a time. Failures defer that ID, never the entire queue.
export function useHandoffs(cases: Case[], offline: boolean, send: (action: Action) => void) {
  const [failures, setFailures] = useState(new Map<string, Failure>())
  useEffect(() => {
    if (offline) return
    const now = Date.now()
    let earliest = Infinity
    const next = cases
      .slice()
      .reverse()
      .find(({ packet, received }) => {
        if (received) return false
        const due = failures.get(packet.id)?.next ?? 0
        earliest = Math.min(earliest, due)
        return due <= now
      })
    if (!next) {
      if (earliest === Infinity) return
      const timer = window.setTimeout(
        () => setFailures(new Map(failures)),
        Math.min(60000, earliest - now),
      )
      return () => clearTimeout(timer)
    }
    const { packet } = next
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 5000)
    let disposed = false
    async function sync() {
      let blocked = false
      try {
        const res = await fetch('./api/drills', {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(packet),
        })
        blocked = permanent.has(res.status)
        if (!res.ok) throw Error('Handoff unavailable')
        const receipt = await res.json()
        if (receipt?.id !== packet.id || receipt.received !== true) throw Error('Invalid receipt')
        if (disposed) return
        if (failures.has(packet.id)) {
          const updated = new Map(failures)
          updated.delete(packet.id)
          setFailures(updated)
        }
        send({ type: 'ack', id: packet.id })
      } catch {
        if (disposed) return
        const attempts = (failures.get(packet.id)?.attempts ?? 0) + 1
        const delay = Math.min(60000, 8000 * 2 ** (attempts - 1))
        setFailures(
          new Map(failures).set(packet.id, {
            attempts,
            next: blocked ? Infinity : Date.now() + delay,
          }),
        )
      } finally {
        window.clearTimeout(timeout)
      }
    }
    sync()
    return () => {
      disposed = true
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [send, offline, cases, failures])

  const pending = cases.filter((c) => !c.received)
  const rejected = new Set(
    pending.filter((c) => failures.get(c.packet.id)?.next === Infinity).map((c) => c.packet.id),
  )
  const retry = pending.some((c) => failures.has(c.packet.id) && !rejected.has(c.packet.id))
  return { pending, rejected, retry, retryNow: () => setFailures(new Map()) }
}

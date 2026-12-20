import { useCallback, useEffect, useRef, useState } from 'react'
import { type Cases, type Info, claim, cleanPass, reconcile, send } from './cases.ts'
import type { Hazard } from './engine.ts'

const key = 'roadrelay:cases:1'
// The replay rider is rider 7. Other riders are added by the desk's simulate button.
export const replayRider = 7
const jump = 150 // a bigger move than this is a seek, not riding past

function load(): Cases {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? '{}')
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  } catch {
    return {}
  }
}

export function useCases(spots: Hazard[], m: number, now: number, resolve: (key: string) => void) {
  const [cases, set] = useState<Cases>(load)
  const prevM = useRef(m)
  const apply = useCallback((change: (c: Cases) => Cases) => {
    set((prev) => {
      const next = change(prev)
      if (next === prev) return prev
      try {
        localStorage.setItem(key, JSON.stringify(next))
      } catch {
        /* The case list stays in memory. */
      }
      return next
    })
  }, [])

  // Riding past a hazard under repair is a clean pass.
  useEffect(() => {
    const from = prevM.current
    prevM.current = m
    if (m <= from || m - from > jump) return
    for (const h of spots)
      if (cases[h.key]?.status === 'Repair claimed' && from < h.m && h.m <= m)
        apply((c) => cleanPass(c, h.key, replayRider, Date.now()))
  }, [m, spots, cases, apply])

  useEffect(() => apply((c) => reconcile(c, spots, now)), [spots, now, apply])

  // A hazard verified fixed stops warning riders.
  const sent = useRef(new Set<string>())
  useEffect(() => {
    for (const c of Object.values(cases)) {
      if (
        c.status === 'Verified fixed' &&
        spots.some((h) => h.key === c.key) &&
        !sent.current.has(c.key)
      ) {
        sent.current.add(c.key)
        resolve(c.key)
      }
      if (c.status !== 'Verified fixed') sent.current.delete(c.key)
    }
  }, [cases, spots, resolve])

  return {
    cases,
    send: (k: string, info: Info) => apply((c) => send(c, k, Date.now(), info)),
    claim: (k: string) => apply((c) => claim(c, k, Date.now())),
    pass: (k: string, rider: number) => apply((c) => cleanPass(c, k, rider, Date.now())),
    reset: () => apply(() => ({})),
  }
}

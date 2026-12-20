import type { Hazard } from './engine.ts'
import { type Band, dueDays } from './fixfirst.ts'

// One case per hazard. A repair claim is not proof. The case closes only after
// distinct riders pass the spot cleanly, and reopens if it is reported again.
export type Status = 'Open' | 'Sent' | 'Repair claimed' | 'Verified fixed' | 'Reopened'
export type Pass = { rider: number; at: number }
// What the hazard looked like when it was sent, kept so a closed case can still be shown.
export type Info = { kind: string; m: number; band: Band; score: number; riders: number }
export type CaseRec = {
  key: string
  status: Status
  info?: Info
  sentAt?: number
  claimedAt?: number
  closedAt?: number
  passes: Pass[]
  history: { at: number; text: string }[]
}
export type Cases = Record<string, CaseRec>
export const proofNeeded = 3
const day = 86400000

const blank = (key: string): CaseRec => ({ key, status: 'Open', passes: [], history: [] })
function edit(cases: Cases, key: string, change: (c: CaseRec) => void): Cases {
  const next = { ...cases, [key]: structuredClone(cases[key] ?? blank(key)) }
  change(next[key])
  return next
}
const note = (c: CaseRec, at: number, text: string) => c.history.push({ at, text })

export function send(cases: Cases, key: string, now: number, info?: Info) {
  const c = cases[key]
  if (c && c.status !== 'Open' && c.status !== 'Reopened') return cases
  return edit(cases, key, (c) => {
    c.status = 'Sent'
    c.info = info ?? c.info
    c.sentAt = now
    c.passes = []
    c.closedAt = undefined
    note(c, now, 'Sent to the agency')
  })
}

export function claim(cases: Cases, key: string, now: number) {
  if (cases[key]?.status !== 'Sent') return cases
  return edit(cases, key, (c) => {
    c.status = 'Repair claimed'
    c.claimedAt = now
    c.passes = []
    note(c, now, `Agency says it is repaired. Needs ${proofNeeded} clean passes to close`)
  })
}

// Only a pass after the claim counts, and each rider counts once.
export function cleanPass(cases: Cases, key: string, rider: number, now: number) {
  const c = cases[key]
  if (c?.status !== 'Repair claimed' || (c.claimedAt ?? Infinity) > now) return cases
  if (c.passes.some((p) => p.rider === rider)) return cases
  return edit(cases, key, (c) => {
    c.passes.push({ rider, at: now })
    note(c, now, `Rider ${rider} passed cleanly (${c.passes.length} of ${proofNeeded})`)
    if (c.passes.length >= proofNeeded) {
      c.status = 'Verified fixed'
      c.closedAt = now
      note(c, now, 'Verified fixed by riders, not by a photo')
    }
  })
}

// A fresh confirmed report after a claim or a closure means the repair did not hold.
export function reconcile(cases: Cases, spots: Hazard[], now: number) {
  let next = cases
  for (const c of Object.values(cases)) {
    const since =
      c.status === 'Verified fixed'
        ? c.closedAt
        : c.status === 'Repair claimed'
          ? c.claimedAt
          : undefined
    if (since == null) continue
    const again = spots.find((h) => h.key === c.key && h.last > since)
    if (!again) continue
    next = edit(next, c.key, (x) => {
      x.status = 'Reopened'
      x.passes = []
      x.closedAt = undefined
      note(x, now, 'Reported again after the repair claim. Reopened')
    })
  }
  return next
}

export const dueAt = (c: CaseRec, band: Band) =>
  c.sentAt == null ? undefined : c.sentAt + dueDays[band] * day
export type Overdue = { level: 0 | 1 | 2; days: number }
// Escalation is time only: one level when late, a second after a further week.
export function overdue(c: CaseRec, band: Band, now: number): Overdue {
  const due = dueAt(c, band)
  if (due == null || c.status === 'Verified fixed' || now <= due) return { level: 0, days: 0 }
  const days = Math.ceil((now - due) / day)
  return { level: days > 7 ? 2 : 1, days }
}
export const escalation = [
  'On time',
  'Overdue. Escalate to the project director',
  'Escalate to the regional office',
]

export function scorecard(cases: Cases, active: string[], now: number) {
  const all = Object.values(cases)
  const live = all.filter((c) => c.status !== 'Verified fixed')
  return {
    open: active.filter((k) => cases[k]?.status !== 'Verified fixed').length,
    overdue: live.filter((c) => c.info && overdue(c, c.info.band, now).level > 0).length,
    fixed: all.filter((c) => c.status === 'Verified fixed').length,
    reopened: live.filter((c) => c.status === 'Reopened' && active.includes(c.key)).length,
  }
}
export const statusOf = (cases: Cases, key: string): Status => cases[key]?.status ?? 'Open'

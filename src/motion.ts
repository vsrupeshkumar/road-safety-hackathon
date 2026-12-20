// One shared decision on whether the rider is stopped. The Live page evaluates it
// at render time and again at the instant a report is filed, so a rider who starts
// moving between opening a dialog and tapping a button cannot submit.
//
// The function is pure and stateless: the same fixes and clock give the same
// answer. Hysteresis comes from the enter and exit thresholds, not from memory, so
// clearing the buffer (GPS gap, permission loss, page suspension, route departure)
// clears every bit of earlier stop evidence.
import { eventSettings, motionSettings } from './settings.ts'

export type MotionFix = {
  /** Fix time, ms since epoch (GeolocationPosition.timestamp). */
  t: number
  /** Signed progress along the corridor, metres. */
  m: number
  /** Browser-reported accuracy radius, metres. */
  accuracy: number
  /** Reported ground speed, m/s. null when the device gives none. */
  speed: number | null
  /** Within the corridor gate. */
  onRoute: boolean
}
export type MotionState = 'UNKNOWN' | 'MOVING' | 'STOP_CANDIDATE' | 'STOPPED' | 'STALE'
export type MotionDecision = {
  state: MotionState
  reason: string
  /** Only true for STOPPED. Every distracting manual action checks this. */
  canReport: boolean
  /** How long the current still run has lasted, ms. */
  stillMs: number
  /** How much longer the rider must stay still, ms. */
  remainingMs: number
  /** True when no numeric speed supported the decision. */
  positionOnly: boolean
}

const S = motionSettings
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)

/** Normalise a browser speed. iOS reports −1 for "unknown"; NaN and Infinity also
 * mean unknown. A negative or impossible value must never read as stopped. */
export function speedOf(raw: number | null | undefined): number | null {
  if (!finite(raw) || raw < 0 || raw > S.maxSpeed) return null
  return raw
}

const plausible = (a: MotionFix, b: MotionFix) =>
  Math.abs(b.m - a.m) <= ((b.t - a.t) / 1000) * S.maxSpeed + a.accuracy + b.accuracy

/** Append a fix and bound the history. Returns a new array. Out-of-order or
 * duplicate timestamps are ignored; an impossible jump restarts the history. */
export function remember(history: MotionFix[], fix: MotionFix): MotionFix[] {
  if (![fix.t, fix.m, fix.accuracy].every(finite) || fix.accuracy < 0) return []
  const last = history.at(-1)
  if (last && fix.t <= last.t) return history
  if (last && (!plausible(last, fix) || fix.t - last.t > S.gapMs)) return [fix]
  return [...history.filter((q) => q.t >= fix.t - S.historyMs), fix].slice(-S.historyMax)
}

const decision = (
  state: MotionState,
  reason: string,
  extra: Partial<MotionDecision> = {},
): MotionDecision => ({
  state,
  reason,
  canReport: state === 'STOPPED',
  stillMs: 0,
  remainingMs: 0,
  positionOnly: false,
  ...extra,
})

export function motionState(history: MotionFix[], now: number): MotionDecision {
  const last = history.at(-1)
  if (!last || !finite(now)) return decision('UNKNOWN', 'Waiting for a fresh location')
  if (now - last.t > S.freshMs || last.t - now > 3000)
    return decision('STALE', 'Waiting for a fresh location')
  if (!last.onRoute) return decision('UNKNOWN', 'Outside the pilot route')
  if (last.accuracy > S.maxAccuracyM) return decision('UNKNOWN', 'Location accuracy too low')
  // The contiguous run of credible fixes that ends at the latest fix.
  let start = history.length - 1
  while (start > 0) {
    const a = history[start - 1]
    const b = history[start]
    if (b.t - a.t > S.gapMs || !a.onRoute || a.accuracy > S.maxAccuracyM || !plausible(a, b)) break
    start--
  }
  const run = history.slice(start)
  const speed = speedOf(last.speed)
  if (speed !== null && speed > S.movingSpeed) return decision('MOVING', 'Moving')
  // Displacement can show movement despite a zero or missing speed reading.
  const prior =
    run.findLast((q) => last.t - q.t >= 2000) ?? run.findLast((q) => last.t - q.t >= 1000)
  if (prior) {
    const rate = (Math.abs(last.m - prior.m) * 1000) / (last.t - prior.t)
    const noise = Math.max(prior.accuracy, last.accuracy)
    if (rate > S.movingSpeed && Math.abs(last.m - prior.m) > Math.max(S.stillSpreadM, noise))
      return decision('MOVING', speed === null ? 'Moving' : 'Moving despite a low speed reading')
  }
  const positionOnly = speed === null
  const spread = positionOnly
    ? S.positionOnlySpreadM
    : Math.max(S.stillSpreadM, S.stillAccuracyFactor * last.accuracy)
  // Walk back while every fix stays still and near the latest position.
  let i = run.length - 1
  while (i > 0) {
    const q = run[i - 1]
    const v = speedOf(q.speed)
    const still = positionOnly
      ? v === null || v <= S.stopExitSpeed
      : v !== null && v <= S.stopExitSpeed
    if (
      !still ||
      Math.abs(q.m - last.m) > spread ||
      (positionOnly && q.accuracy > S.positionOnlyAccuracyM)
    )
      break
    i--
  }
  let still = run.slice(i)
  if (!positionOnly) {
    // A stop begins only at a reading at or below the entry threshold.
    const begin = still.findIndex((q) => (speedOf(q.speed) ?? Infinity) <= S.stopEnterSpeed)
    still = begin === -1 ? [] : still.slice(begin)
  } else if (last.accuracy > S.positionOnlyAccuracyM) {
    return decision('UNKNOWN', 'Speed unavailable and location too coarse', { positionOnly })
  }
  const need = positionOnly ? S.positionOnlyDwellMs : S.dwellMs
  const minFixes = positionOnly ? 6 : 3
  const stillMs = still.length ? last.t - still[0].t : 0
  const remainingMs = Math.max(0, need - stillMs)
  if (still.length >= minFixes && stillMs >= need)
    return decision('STOPPED', positionOnly ? 'Stopped (position only)' : 'Stopped', {
      stillMs,
      positionOnly,
    })
  if (still.length)
    return decision(
      'STOP_CANDIDATE',
      positionOnly ? 'Speed unavailable. Hold still to confirm a stop' : 'Confirming stop',
      { stillMs, remainingMs, positionOnly },
    )
  return decision(
    positionOnly ? 'UNKNOWN' : 'MOVING',
    positionOnly ? 'Speed unavailable' : 'Slowing',
    { positionOnly },
  )
}

export type EventLocation =
  | { status: 'located'; m: number; method: 'nearest' | 'interpolated'; fixAt: number }
  | { status: 'pending' }
  | { status: 'uncertain'; reason: string }

/** Choose a corridor position for a sensor event at time `at`, using only fixes
 * close to that instant. Never substitutes a later parking position. */
export function locateEvent(at: number, fixes: MotionFix[], now: number): EventLocation {
  const E = eventSettings
  if (!finite(at)) return { status: 'uncertain', reason: 'Invalid event time' }
  const before = fixes.findLast((q) => q.t <= at)
  const after = fixes.find((q) => q.t > at)
  const near = [before, after]
    .filter((q): q is MotionFix => !!q && q.onRoute && Math.abs(q.t - at) <= E.nearestFixMs)
    .sort((a, b) => Math.abs(a.t - at) - Math.abs(b.t - at))[0]
  if (near) return { status: 'located', m: Math.round(near.m), method: 'nearest', fixAt: near.t }
  if (
    before &&
    after &&
    before.onRoute &&
    after.onRoute &&
    after.t - before.t <= E.bracketMaxMs &&
    plausible(before, after)
  ) {
    const f = (at - before.t) / (after.t - before.t)
    return {
      status: 'located',
      m: Math.round(before.m + f * (after.m - before.m)),
      method: 'interpolated',
      fixAt: at,
    }
  }
  if (!after && now - at < E.resolveWithinMs) return { status: 'pending' }
  return {
    status: 'uncertain',
    reason: before || after ? 'No location close to the jolt' : 'No location during the jolt',
  }
}

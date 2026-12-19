// Only signed progress on the mapped corridor, never the lane or the carriageway.
export type Reading = { t: number; m: number; accuracy: number; speed?: number | null }
export type Direction = -1 | 0 | 1
export const gapMs = 5000
const windowMs = 8000
export const recoveryMs = 10000
const stationary = (p: Reading) => p.speed != null && p.speed <= 1

export function record(track: Reading[], p: Reading): Reading[] {
  if (![p.m, p.t, p.accuracy].every(Number.isFinite) || p.accuracy > 50 || p.accuracy < 0) return []
  const last = track.at(-1)
  if (!last) return [p]
  const dt = p.t - last.t
  if (dt <= 0) return track
  if (
    dt > recoveryMs ||
    stationary(p) ||
    stationary(last) ||
    Math.abs(p.m - last.m) > dt * 0.055 + last.accuracy + p.accuracy
  )
    return [p]
  // Keep a short anchor until two seconds of new observations are available.
  const returning =
    dt > gapMs || track.some((q, i) => i > 0 && q.t - track[i - 1].t > gapMs && p.t - q.t < 2000)
  const retain = returning ? recoveryMs + 4000 : windowMs
  // Keep the newest fix in each half-second bucket. Bounded even with a fast receiver.
  return [
    ...track
      .filter((q) => q.t >= p.t - retain && Math.floor(q.t / 500) < Math.floor(p.t / 500))
      .slice(-16),
    p,
  ]
}

// Compare the last observations with the inbound trend before relying on
// a long-window slope. One outlier alone is not evidence of a reversal.
function turn(track: Reading[]): Direction | undefined {
  const end = track[track.length - 1]
  const mid = track.findLast((q) => end.t - q.t >= 800)
  if (!mid) return
  const pivot = track.findLast((q) => mid.t - q.t >= 800)
  if (!pivot || end.t - pivot.t > 4000) return
  const inbound = track.slice(0, track.indexOf(pivot) + 1)
  if (inbound.length < 3 || pivot.t - inbound[0].t < 2000) return
  const speed = medianSlope(inbound)
  if (!Number.isFinite(speed) || Math.abs(speed) < 2) return
  const sign = speed > 0 ? 1 : -1
  const error = Math.max(5, (pivot.accuracy + mid.accuracy + end.accuracy) / 3)
  if ((Math.abs(speed) * (pivot.t - inbound[0].t)) / 1000 < 2 * error) return
  const fitted = inbound.map((q) => q.m + (speed * (pivot.t - q.t)) / 1000).sort((a, b) => a - b)
  const centre = fitted[Math.floor(inbound.length / 2)]
  // Blend the last measured pivot with an estimate from the entire approach.
  const peak = (centre + pivot.m) / 2
  const departure = (peak - end.m) * sign
  const midDeparture = (peak - mid.m) * sign
  const innovation = midDeparture + (Math.abs(speed) * (mid.t - pivot.t)) / 1000
  // Compare both observed departures with the prediction of a continuing
  // approach. Weight the second sample by elapsed time. The turnaround can
  // fall between observations, so allow a delayed first change of position.
  const ratio = (mid.t - pivot.t) / (end.t - pivot.t)
  const displacement = (departure + ratio * midDeparture) / (1 + ratio * ratio)
  const residual = midDeparture - ratio * displacement
  const changed =
    innovation > 0.3 * error &&
    displacement > 0.4 * error &&
    innovation + displacement > 1.1 * error &&
    Math.abs(residual) < 1.5 * error
  const reliable =
    error <= 20
      ? changed && (mid.m - end.m) * sign > -error * 0.65
      : departure > 0.55 * error &&
        innovation > 0.5 * error &&
        midDeparture > -0.7 * error &&
        (mid.m - end.m) * sign > -error * 0.45
  if (reliable && (pivot.m - end.m) * sign > 0) return sign > 0 ? -1 : 1
  // One surprising step may be the beginning of a turn. Drop the old
  // direction if the preceding fix was plausible. Do not flip on a spike.
  if (
    (mid.m - end.m) * sign >= error &&
    Math.abs(innovation) < error &&
    departure + (Math.abs(speed) * (end.t - pivot.t)) / 1000 > 1.8 * error
  )
    return 0
  if (departure > error * 0.4 && (pivot.m - end.m) * sign > 0) return 0
}

// A returning fix must independently support motion. No prediction during
// the gap. Contradictory or small displacements require more observations.
function recover(before: Reading[], after: Reading[]): Direction {
  const last = before[before.length - 1]
  const p = after[after.length - 1]
  if (before.length < 2 || after[0].t - last.t > recoveryMs) return 0
  const d = p.m - last.m
  const distance = Math.max(15, p.accuracy + last.accuracy, (p.t - last.t) * 0.002)
  if (Math.abs(d) < distance) return 0
  const sign = d > 0 ? 1 : -1
  const start = before[0]
  if ((last.m - start.m) * sign < -Math.max(6, start.accuracy)) return 0
  if ((p.m - after[0].m) * sign < -p.accuracy) return 0
  return sign
}
// Pick up a departure from a stop without waiting for the old plateau
// to leave the slope window. Require successive consistent increments.
function departure(track: Reading[]): Direction {
  const end = track[track.length - 1]
  if (end.accuracy > 25) return 0
  const tail = track.filter((q) => end.t - q.t <= 4500)
  for (let i = 0; i < tail.length - 2; i++) {
    const start = tail[i]
    const dt = end.t - start.t
    const dx = end.m - start.m
    const sign = dx > 0 ? 1 : -1
    const baseline = track.filter((q) => q.t <= start.t && start.t - q.t <= 3000).map((q) => q.m)
    const steady = baseline.length >= 3 && Math.max(...baseline) - Math.min(...baseline) < 1.5
    const minTravel = steady
      ? Math.max(2.5, end.accuracy * 0.25, dt * 0.0012)
      : Math.max(4, end.accuracy * 0.4, dt * 0.0017)
    if (dt < 2000 || Math.abs(dx) < minTravel) continue
    const mean = Math.abs(dx) / dt
    const consistent = tail.slice(i + 1).every((q, k) => {
      const prior = tail[i + k]
      const speed = ((q.m - prior.m) * sign) / (q.t - prior.t)
      return speed >= mean * 0.2 && speed <= mean * 2
    })
    if (consistent) {
      let against = 0
      for (let j = 1; j < track.length; j++)
        against += Math.max(0, (track[j - 1].m - track[j].m) * sign)
      if (against <= Math.min(3, Math.abs(dx) * 0.25)) return sign
    }
  }
  return 0
}
export function heading(track: Reading[], now: number): Direction {
  const end = track.at(-1)
  if (!end || !Number.isFinite(now) || now - end.t > gapMs || end.t - now > 3000 || stationary(end))
    return 0
  const breakAt = track.findLastIndex((q, i) => i > 0 && q.t - track[i - 1].t > gapMs)
  if (breakAt > 0) {
    const after = track.slice(breakAt)
    if (after.length < 3 || end.t - after[0].t < 2000)
      return recover(track.slice(0, breakAt), after)
    track = after
  }
  const span = end.t - track[0].t
  if (track.length < 3 || span < 2000) return 0
  // When speed is unavailable, two nearly flat, slowing intervals
  // should not inherit a moving approach from the rest of the window.
  if (end.speed == null) {
    const one = track.findLast((q) => end.t - q.t >= 800)
    const two = one && track.findLast((q) => one.t - q.t >= 800)
    if (one && two) {
      const lastSpeed = (Math.abs(end.m - one.m) * 1000) / (end.t - one.t)
      const priorSpeed = (Math.abs(one.m - two.m) * 1000) / (one.t - two.t)
      if (lastSpeed <= 2.2 && priorSpeed <= 4 && lastSpeed <= priorSpeed + 0.2) return 0
    }
  }
  const reversed = turn(track)
  if (reversed !== undefined) return reversed
  const leaving = departure(track)
  if (leaving) return leaving
  const rate = medianSlope(track)
  if (!Number.isFinite(rate) || Math.abs(rate) < 1.5) return 0
  const sign = rate > 0 ? 1 : -1
  // Limit the gain from averaging correlated fixes to one per second.
  const samples = Math.min(track.length, 1 + span / 1000)
  // Near the acceptance limit, assume correlated errors and give no
  // confidence bonus for repeated measurements.
  const discount = Math.max(end.accuracy, track[0].accuracy) > 40 ? 1 : Math.min(1, 4 / samples)
  const uncertainty = (end.accuracy + track[0].accuracy) * discount
  if ((Math.abs(rate) * span) / 1000 < Math.max(16, uncertainty)) return 0
  const recent = track.filter((q) => end.t - q.t <= 3000)
  if (recent.length > 1) {
    const positions = recent.map((q) => q.m)
    if (
      recent.length >= 3 &&
      Math.abs(end.m - recent[recent.length - 2].m) < 0.8 &&
      Math.abs(end.m - recent[recent.length - 3].m) < 2
    )
      return 0
    if (Math.max(...positions) - Math.min(...positions) <= Math.max(2, end.accuracy * 0.25))
      return 0
    if ((end.m - recent[0].m) * sign < -end.accuracy * 0.5) return 0
  }
  return sign
}

function medianSlope(track: Reading[]) {
  // Theil–Sen slope in m/s. Ignore sub-second pairs dominated by receiver jitter.
  const slopes = []
  for (let j = 1; j < track.length; j++) {
    for (let i = 0; i < j; i++) {
      const dt = track[j].t - track[i].t
      if (dt >= 1000) slopes.push(((track[j].m - track[i].m) * 1000) / dt)
    }
  }
  slopes.sort((a, b) => a - b)
  const mid = Math.floor(slopes.length / 2)
  return slopes.length % 2 ? slopes[mid] : (slopes[mid - 1] + slopes[mid]) / 2
}

type Report = { m: number; confirmed: boolean }
export const horizon = 500
export function approach<T extends Report>(
  spots: T[],
  m: number,
  accuracy: number,
  dir: Direction,
) {
  // Each group pin is a 50 m segment, not a precise location.
  const margin = 25 + accuracy
  let ahead: T | undefined
  let nearby: T | undefined
  for (const spot of spots) {
    if (!spot.confirmed) continue
    const gap = spot.m - m
    if (Math.abs(gap) > horizon) continue
    if (Math.abs(gap) <= margin || !dir) {
      if (!nearby || Math.abs(gap) < Math.abs(nearby.m - m)) nearby = spot
    } else if (gap * dir > 0 && (!ahead || Math.abs(gap) < Math.abs(ahead.m - m))) {
      ahead = spot
    }
  }
  return { ahead, nearby, margin }
}

// Only signed progress on the mapped corridor, never the lane or the carriageway.
export type Reading = { t: number; m: number; accuracy: number; speed?: number | null }
export type Direction = -1 | 0 | 1
const gapMs = 5000
const windowMs = 8000
const stationary = (p: Reading) => p.speed != null && p.speed <= 1

export function record(track: Reading[], p: Reading): Reading[] {
  if (![p.m, p.t, p.accuracy].every(Number.isFinite) || p.accuracy > 50 || p.accuracy < 0) return []
  const last = track.at(-1)
  if (!last) return [p]
  const dt = p.t - last.t
  if (dt <= 0) return track
  if (
    dt > gapMs ||
    stationary(p) ||
    stationary(last) ||
    Math.abs(p.m - last.m) > dt * 0.055 + last.accuracy + p.accuracy
  )
    return [p]
  // Keep the newest fix in each half-second bucket. Bounded even with a fast receiver.
  return [
    ...track.filter((q) => q.t >= p.t - windowMs && Math.floor(q.t / 500) < Math.floor(p.t / 500)),
    p,
  ]
}

export function heading(track: Reading[], now: number): Direction {
  return guardedDirection(track, now, medianSlope)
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

// The benchmark also tests ordinary least squares behind identical gates.
export function guardedDirection(
  track: Reading[],
  now: number,
  estimate: (points: Reading[]) => number,
): Direction {
  const end = track.at(-1)
  if (
    !end ||
    !Number.isFinite(now) ||
    now - end.t > gapMs ||
    end.t > now + 3000 ||
    track.length < 3 ||
    stationary(end)
  )
    return 0
  const span = end.t - track[0].t
  if (span < 2000) return 0
  const v = estimate(track)
  if (!Number.isFinite(v)) return 0
  const sign = v > 0 ? 1 : -1
  const resolution = Math.max(10, track[0].accuracy + end.accuracy)
  if (Math.abs(v) < 1.5 || (Math.abs(v) * span) / 1000 < resolution) return 0
  // A reversal has to persist across independent intervals. A single bad
  // penultimate fix cannot flip the direction. Leave marginal cases unsigned.
  const fromEnd = (ms: number) => track.findLast((q) => end.t - q.t >= ms)
  const one = fromEnd(800)
  const two = one && track.findLast((q) => one.t - q.t >= 800)
  if (one && two && end.t - two.t <= 4000) {
    const backward = (two.m - end.m) * sign
    const sustained = (two.m - one.m) * sign > 0 && (one.m - end.m) * sign > 0
    if (sustained && backward > 1.25 * (end.accuracy + two.accuracy) && backward > 12)
      return sign === 1 ? -1 : 1
    if (
      backward > Math.max(4, end.accuracy / 2) &&
      (sustained || (one.m - end.m) * sign > end.accuracy)
    )
      return 0
  }
  const recent = fromEnd(3000) ?? track[0]
  if ((end.m - recent.m) * sign <= Math.max(2, end.accuracy * 0.35)) return 0
  return sign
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

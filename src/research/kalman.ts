// Constant-velocity Kalman filter on along-route position (metres). Experimental.
import type { Direction, Reading } from '../approach.ts'

export type KalmanState = { t: number; s: number; v: number; P: [number, number, number, number] }
export const kalmanSettings = { accelSigma: 1.5, confidence: 2, minSpeed: 0.8, maxGapMs: 10000 }

export function kalmanStep(k: KalmanState | null, r: Reading, o = kalmanSettings): KalmanState {
  const R = Math.max(1, r.accuracy) ** 2
  if (!k || r.t - k.t > o.maxGapMs || r.t <= k.t) return { t: r.t, s: r.m, v: 0, P: [R, 0, 0, 100] }
  const dt = (r.t - k.t) / 1000
  const q = o.accelSigma ** 2
  // Predict: x = F x, P = F P F' + Q (white-noise acceleration).
  const s = k.s + k.v * dt
  const v = k.v
  const [p00, p01, p10, p11] = k.P
  let a = p00 + dt * (p10 + p01) + dt * dt * p11 + (q * dt ** 4) / 4
  let b = p01 + dt * p11 + (q * dt ** 3) / 2
  let c = p10 + dt * p11 + (q * dt ** 3) / 2
  let d = p11 + q * dt * dt
  // Update with position only.
  const S = a + R
  const k0 = a / S
  const k1 = c / S
  const y = r.m - s
  const out = { t: r.t, s: s + k0 * y, v: v + k1 * y, P: [0, 0, 0, 0] as KalmanState['P'] }
  ;[a, b, c, d] = [(1 - k0) * a, (1 - k0) * b, c - k1 * a, d - k1 * b]
  out.P = [a, b, c, d]
  return out
}

export function kalmanDirection(k: KalmanState | null, o = kalmanSettings): Direction {
  if (!k) return 0
  const sd = Math.sqrt(Math.max(0, k.P[3]))
  if (Math.abs(k.v) < o.minSpeed || Math.abs(k.v) < o.confidence * sd) return 0
  return k.v > 0 ? 1 : -1
}

// Online three-state direction filter: forward (+1), stopped (0), back (-1). Experimental.
import type { Direction, Reading } from '../approach.ts'

export const hmmSettings = { stay: 0.97, typicalSpeed: 9, speedSpread: 6, threshold: 0.9, maxGapMs: 10000 }
export type HmmState = { last: Reading; p: [number, number, number] } // [back, stopped, forward]

const normal = (x: number, mu: number, sd: number) => Math.exp(-0.5 * ((x - mu) / sd) ** 2) / sd

export function hmmStep(h: HmmState | null, r: Reading, o = hmmSettings): HmmState {
  if (!h || r.t <= h.last.t || r.t - h.last.t > o.maxGapMs) return { last: r, p: [1 / 3, 1 / 3, 1 / 3] }
  const dt = (r.t - h.last.t) / 1000
  const dm = r.m - h.last.m
  const noise = Math.hypot(Math.max(1, r.accuracy), Math.max(1, h.last.accuracy)) * 0.6
  const moveSd = Math.hypot(noise, o.speedSpread * dt)
  const like = [normal(dm, -o.typicalSpeed * dt, moveSd), normal(dm, 0, noise), normal(dm, o.typicalSpeed * dt, moveSd)]
  const move = (1 - o.stay) / 2
  const prior = [0, 1, 2].map((j) => h.p.reduce((sum, pi, i) => sum + pi * (i === j ? o.stay : move), 0))
  const post = prior.map((x, i) => x * like[i])
  const z = post.reduce((a, b) => a + b, 0) || 1
  return { last: r, p: post.map((x) => x / z) as HmmState['p'] }
}

export function hmmDirection(h: HmmState | null, o = hmmSettings): Direction {
  if (!h) return 0
  if (h.p[2] >= o.threshold) return 1
  if (h.p[0] >= o.threshold) return -1
  return 0
}

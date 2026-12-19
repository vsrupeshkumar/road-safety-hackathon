import { deceleration } from './engine.ts'

export const crossingDistance = 42
export const practiceSpeeds = [30, 40, 48] as const

// Leave the forecast's assumed reaction interval out of the drill. This
// exercise measures that interval directly, from the visible cue to input.
export function attempt(kph: number, wet: boolean, seconds: number) {
  const v = kph / 3.6
  const reaction = v * seconds
  const braking = (v * v) / (2 * deceleration(wet))
  const total = reaction + braking
  return {
    reaction,
    braking,
    total,
    reserve: crossingDistance - total,
    duration: v / deceleration(wet),
  }
}
export function brakingMotion(kph: number, wet: boolean, seconds: number, elapsed: number) {
  const v = kph / 3.6
  const a = deceleration(wet)
  const t = Math.min(Math.max(0, elapsed), v / a)
  return {
    kph: Math.max(0, (v - a * t) * 3.6),
    gap: crossingDistance - v * seconds - v * t + (a * t * t) / 2,
    stopped: t >= v / a,
  }
}

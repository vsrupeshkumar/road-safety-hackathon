// What-if planner: the same corridor under different conditions, side by side. It reuses the
// fix-first scoring and the pre-ride braking physics. The extra numbers below (how far away a
// rider first notices each kind of hazard) are assumptions, written down so they can be argued
// with. Nothing here is validated against crashes, and the hazards are whatever the app holds.
import type { Hazard, Kind } from './engine.ts'
import { type Ranked, isNight, rank } from './fixfirst.ts'
import { reaction, sights, stoppingMetres } from './preride.ts'
import { lengthM } from './route.ts'

export type Scenario = {
  id: string
  name: string
  night: boolean
  wet: boolean
  sight: string // id from preride sights
  speed: number // km/h
  fixes: number // how many of the worst hazards get repaired first
}
export const speeds = [20, 30, 40, 50, 60] as const
export const maxVariants = 4

// How far a rider first notices a hazard: capped by what they can see, by headlight range at
// night, and scaled by how small and low-contrast the hazard is.
export const noticeCap = { day: 80, night: 40 }
export const noticeScale: Record<Kind, number> = {
  Pothole: 0.6,
  'Loose gravel': 0.5,
  'Blind crossing': 1,
}

export type Miss = { ranked: Ranked; noticed: number; margin: number }
export type Result = {
  risk: number
  left: number
  total: number
  stop: number
  minutes: number
  misses: Miss[]
  worst: number | null
}

export function visibility(s: Scenario) {
  return (sights.find((x) => x.id === s.sight) ?? sights[0]).metres
}

export function evaluate(spots: Hazard[], s: Scenario): Result {
  const all = rank(spots, { night: s.night, wet: s.wet })
  const left = all.slice(Math.min(Math.max(0, s.fixes), all.length))
  const vis = visibility(s)
  const stop = stoppingMetres(s.speed, s.wet ? 'wet' : 'dry', reaction(vis, s.night))
  const cap = Math.min(vis, s.night ? noticeCap.night : noticeCap.day)
  const checked = left.map((ranked) => {
    const noticed = cap * noticeScale[ranked.hazard.kind]
    return { ranked, noticed, margin: noticed - stop }
  })
  return {
    risk: Math.round(left.reduce((n, x) => n + x.score, 0) * 10) / 10,
    left: left.length,
    total: all.length,
    stop: Math.round(stop),
    minutes: Math.max(1, Math.round(lengthM / (s.speed / 3.6) / 60)),
    misses: checked.filter((x) => x.margin < 0),
    worst: checked.length ? Math.round(Math.min(...checked.map((x) => x.margin))) : null,
  }
}

export function starter(now: number): Scenario[] {
  const night = isNight(now)
  const base = { night, wet: false, sight: 'clear', speed: 40, fixes: 0 }
  return [
    { id: 'a', name: 'As things are', ...base },
    { id: 'b', name: 'Fix the 3 worst first', ...base, fixes: 3 },
    { id: 'c', name: 'Ride slower', ...base, speed: 30 },
  ]
}

// Position of the best variant: lowest leftover risk, then fewest missed hazards, then quickest.
export function best(results: Result[]) {
  let at = 0
  results.forEach((r, i) => {
    const b = results[at]
    if (
      r.risk < b.risk ||
      (r.risk === b.risk && r.misses.length < b.misses.length) ||
      (r.risk === b.risk && r.misses.length === b.misses.length && r.minutes < b.minutes)
    )
      at = i
  })
  return at
}

export function change(base: Result, r: Result) {
  if (base.risk === 0) return r.risk === 0 ? 0 : 100
  return Math.round(((r.risk - base.risk) / base.risk) * 100)
}

export function sentence(s: Scenario, r: Result) {
  const bits = [
    `${s.night ? 'Night' : 'Day'}, ${s.wet ? 'wet' : 'dry'} road, ${s.speed} km/h.`,
    r.total === 0
      ? 'No confirmed hazards on the corridor.'
      : `${r.left} of ${r.total} hazards left, danger ${r.risk}.`,
  ]
  if (r.left)
    bits.push(
      r.misses.length
        ? `You would not stop in time for ${r.misses.length} of them (you need about ${r.stop} m).`
        : `You could stop for all of them (you need about ${r.stop} m).`,
    )
  bits.push(`About ${r.minutes} min end to end.`)
  return bits.join(' ')
}

export function shareText(scenarios: Scenario[], results: Result[]) {
  const win = best(results)
  return [
    'RoadRelay what-if, Baramunda to Vani Vihar (NH 16):',
    ...scenarios.map((s, i) => `${i === win ? '* ' : '- '}${s.name}: ${sentence(s, results[i])}`),
    '* is the safest of these. Hazards and numbers are a demo model, not a crash forecast.',
  ].join('\n')
}

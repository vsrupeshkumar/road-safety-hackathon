// Run without the optional Seattle projection for the deterministic NH 16 experiment alone.
import { readFileSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
// Reproduce every prior comparator with its original filter and first-fix reset.
import {
  approach,
  heading as previous,
  record,
  guardedDirection,
} from './reference/approach-4cc072b.ts'
import * as live from '../src/approach.ts'
import { coordinates, position, project, distance } from '../src/route.ts'

const sign = Math.sign
function leastSquares(track) {
  const a = track[0]
  let x = 0,
    y = 0,
    xx = 0,
    xy = 0
  for (const p of track) {
    const t = p.t - a.t
    const d = p.m - a.m
    x += t
    y += d
    xx += t * t
    xy += t * d
  }
  const n = track.length
  return ((n * xy - x * y) / (n * xx - x * x)) * 1000
}
function directions(track, now) {
  if (track.length < 2) return { pair: 0, window: 0, ols: 0, guardedOLS: 0, previous: 0 }
  const p = track.at(-1)
  return {
    pair: sign(p.m - track.at(-2).m),
    window: sign(p.m - track[0].m),
    ols: sign(leastSquares(track)),
    guardedOLS: guardedDirection(track, now, leastSquares),
    previous: previous(track, now),
  }
}
const seed = Number(process.argv[3] ?? 20261219)
let state = seed
const random = () => {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0
  return state / 4294967296
}
const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random())
function sample(m, t, accuracy) {
  const [lat, lon] = coordinates(position(m).point).split(', ').map(Number)
  const fix = project(lat + (normal() * accuracy) / 222390, lon + (normal() * accuracy) / 208500)
  return { m: fix.m, xy: fix.point, t, accuracy }
}
// Reproduce only HazardMesh's published angular and distance gate, in the
// local map plane. A phone course from its two most recent fixes is a proxy.
function cone(spots, p, prev) {
  if (!prev) return
  const dx = p.xy[0] - prev.xy[0],
    dy = p.xy[1] - prev.xy[1]
  if (!dx && !dy) return
  let best = Infinity,
    selected
  for (const spot of spots) {
    const target = position(spot.m).point
    const gap = distance(p.xy, target)
    const x = target[0] - p.xy[0],
      y = target[1] - p.xy[1]
    if (
      gap >= 15 &&
      gap <= 500 &&
      gap < best &&
      dx * x + dy * y >= Math.SQRT1_2 * Math.hypot(dx, dy) * Math.hypot(x, y)
    ) {
      selected = spot
      best = gap
    }
  }
  return selected
}
const metrics = {}
function score(bucket, method, actual, expected) {
  metrics[bucket] ??= {}
  const set = metrics[bucket]
  set[method] ??= { n: 0, positive: 0, issued: 0, correct: 0, emptyCorrect: 0 }
  const v = set[method]
  v.n++
  if (expected) v.positive++
  if (actual) {
    v.issued++
    if (actual === expected) v.correct++
  } else if (!expected) v.emptyCorrect++
}

const scenarios = ['ordinary', 'noisy', 'spike', 'gap', 'stop', 'turn']
const cases = []
for (const scenario of scenarios) {
  for (let trial = 0; trial < 4000; trial++) {
    const direction = trial % 2 ? 1 : -1
    const end = 1000 + 50 * Math.floor(random() * 80)
    const accuracy = scenario === 'noisy' ? 32 : 10
    const speed = 5 + random() * 16
    const fixes = []
    for (let i = 0; i <= 8; i++) {
      if (scenario === 'gap' && i > 1 && i < 8) continue
      // During a turn the rider has only been moving the new way for two seconds.
      const seconds = scenario === 'stop' ? 0 : scenario === 'turn' ? Math.abs(i - 6) - 2 : i - 8
      const bias = scenario === 'spike' && i === 7 ? direction * 38 : 0
      const point = sample(end + direction * speed * seconds + bias, i * 1000, accuracy)
      if (scenario === 'stop' && trial % 4 < 2) point.speed = 0
      fixes.push(point)
    }
    const ahead = { m: end + direction * (75 + 50 * Math.floor(random() * 8)), confirmed: true }
    const passed = { m: end - direction * (75 + 50 * Math.floor(random() * 8)), confirmed: true }
    const spots = [[ahead, passed], [ahead], [passed], []][Math.floor(trial / 2) % 4]
    const expected = scenario !== 'stop' && spots.includes(ahead) ? ahead : undefined
    const track = fixes.reduce(record, [])
    const p = track.at(-1)
    const nearest = spots.toSorted((a, b) => Math.abs(a.m - p.m) - Math.abs(b.m - p.m))[0]
    // Supplying ideal travel direction shows how much the course input matters.
    const tangent = position(end + direction * 2).point
    const at = position(end).point
    const ideal = { xy: [p.xy[0] + at[0] - tangent[0], p.xy[1] + at[1] - tangent[1]] }
    const current = fixes.reduce(live.record, [])
    const choices = {
      nearest,
      cone: cone(spots, p, track.at(-2)),
      idealCourseCone: scenario === 'stop' ? undefined : cone(spots, p, ideal),
    }
    for (const [method, dir] of Object.entries(directions(track, p.t))) {
      choices[method] = approach(spots, p.m, p.accuracy, dir).ahead
    }
    choices.live = live.approach(spots, p.m, p.accuracy, live.heading(current, p.t)).ahead
    for (const [method, choice] of Object.entries(choices)) {
      score(scenario, method, choice, expected)
      score('combined', method, choice, expected)
    }
    cases.push({ track: current, spots, p })
  }
}
const percent = (a, b) => (b ? +((100 * a) / b).toFixed(2) : null)
for (const set of Object.values(metrics)) {
  for (const r of Object.values(set)) {
    r.precision = percent(r.correct, r.issued)
    r.recall = percent(r.correct, r.positive)
    r.f1 = percent(2 * r.correct, r.positive + r.issued)
    r.accuracy = percent(r.correct + r.emptyCorrect, r.n)
  }
}

function seattle({ samples, length, edges }, accuracy) {
  const sets = { all: {}, moving: {} }
  let track = []
  let active = []
  let outside = 0
  for (const [i, p] of samples.entries()) {
    const prev = samples[i - 6]
    const moving = prev && p.t - prev.t === 6000 && Math.hypot(p.x - prev.x, p.y - prev.y) >= 30
    if (p.m === null) outside++
    track = p.m === null ? [] : record(track, { t: p.t, m: p.m, accuracy })
    active = p.m === null ? [] : live.record(active, { t: p.t, m: p.m, accuracy })
    const compared = { ...directions(track, p.t), live: live.heading(active, p.t) }
    for (const [method, d] of Object.entries(compared)) {
      for (const set of moving ? [sets.all, sets.moving] : [sets.all]) {
        set[method] ??= { n: 0, forward: 0, reverse: 0, unknown: 0 }
        const r = set[method]
        r.n++
        r[d > 0 ? 'forward' : d < 0 ? 'reverse' : 'unknown']++
      }
    }
  }
  return { length, edges, outside, accuracy, ...sets }
}
function timing() {
  const durations = []
  let sum = 0
  for (let i = -3000; i < cases.length; i++) {
    const { track, p, spots } = cases[(i + cases.length) % cases.length]
    const t = performance.now()
    const r = live.approach(spots, p.m, p.accuracy, live.heading(track, p.t))
    if (i >= 0) durations.push((performance.now() - t) * 1000)
    if (r.ahead) sum++
  }
  durations.sort((a, b) => a - b)
  return { n: durations.length, sum, medianUs: durations[12000], p95Us: durations[22800] }
}
const drive =
  process.argv[2] && process.argv[2] !== '-'
    ? JSON.parse(readFileSync(process.argv[2], 'utf8'))
    : null
console.log(
  JSON.stringify(
    {
      seed,
      metrics,
      seattle: drive ? [5, 10, 25].map((a) => seattle(drive, a)) : null,
      timing: timing(),
    },
    null,
    2,
  ),
)

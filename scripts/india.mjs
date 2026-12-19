// Recorded GPX movement, synthetic hazard probes. Future positions are visible
// only to the scorer. No claim that a crossing, crash or U-turn actually occurred.
import { readFileSync } from 'node:fs'
import * as previous from './reference/approach-4cc072b.ts'
import * as live from '../src/approach.ts'
import { lengthM } from '../src/route.ts'
const { tracks, timed, inside, duplicates } = JSON.parse(
  readFileSync(process.argv[2] ?? new URL('../data/nh16.json', import.meta.url)),
)
const blank = () => ({ n: 0, positive: 0, correct: 0, issued: 0, emptyCorrect: 0, wrongWay: 0 })
function percent(a, b) {
  return b ? Number(((a * 100) / b).toFixed(2)) : null
}
function run(model, accuracy) {
  const groups = {
    all: blank(),
    forward: blank(),
    reverse: blank(),
    stationary: blank(),
    masked: blank(),
    natural: blank(),
    cold: blank(),
    reversal: blank(),
    cruising: blank(),
    postChange: blank(),
  }
  const skip = { future: 0, ambiguous: 0 }
  for (const series of tracks) {
    const data = series.map(([t, m]) => ({ t, m, accuracy }))
    let seen = []
    const histories = []
    for (const [i, p] of data.entries()) {
      seen = model.record(seen, p)
      histories.push(seen)
      const next = data[i + 5]
      if (!next || next.t - p.t !== 5000) {
        skip.future++
        continue
      }
      const delta = next.m - p.m
      const stopped = data.slice(i + 1, i + 6).every((q) => Math.abs(q.m - p.m) <= 3)
      if (!stopped && Math.abs(delta) < 15) {
        skip.ambiguous++
        continue
      }
      const truth = stopped ? 0 : Math.sign(delta)
      // Probe 50 m cell centres about 150 m either side. Near either end
      // include only centres inside the route. Select by true forward sign.
      const spots = [-150, 150]
        .map((d) => ({ m: 50 * Math.floor((p.m + d) / 50) + 25, confirmed: true }))
        .filter((s) => s.m >= 0 && s.m <= lengthM)
      const target = spots.find((s) => (s.m - p.m) * truth > 0)
      function score(key, history) {
        const decision = model.prioritize?.(spots, history, p.t)
        const dir = decision?.dir ?? model.heading(history, p.t)
        const chosen = decision ? decision.ahead : model.approach(spots, p.m, accuracy, dir).ahead
        const r = groups[key]
        r.n++
        if (target) r.positive++
        if (chosen) r.issued++
        if (dir && truth && dir !== truth) r.wrongWay++
        if (chosen === target) {
          if (target) r.correct++
          else r.emptyCorrect++
        }
      }
      score('all', seen)
      score(stopped ? 'stationary' : truth > 0 ? 'forward' : 'reverse', seen)
      if (i < 2) score('cold', seen)
      if (i > 0 && p.t - data[i - 1].t > 5000) score('natural', seen)
      const past = data[i - 5]
      if (past && p.t - past.t === 5000 && truth && Math.abs(p.m - past.m) >= 15) {
        score((p.m - past.m) * truth < 0 ? 'reversal' : 'cruising', seen)
      }
      // A delayed check, two seconds after an observed local change of sign.
      // Compare incoming displacement over 5 s with the next 5 s from that pivot.
      // It is a GPX proxy. Small local changes are not verified physical U-turns.
      if (i >= 7 && p.t - data[i - 7].t === 7000) {
        const pivot = data[i - 2].m
        const entry = pivot - data[i - 7].m
        const exit = data[i + 3].m - pivot
        if (Math.abs(entry) >= 15 && Math.abs(exit) >= 15 && entry * exit < 0 && truth * exit > 0)
          score('postChange', seen)
      }
      if (i >= 8 && p.t - data[i - 8].t === 8000) {
        // Hide the same six intervening fixes for every eligible window,
        // including stops. Score the first actual fix back after seven seconds.
        score('masked', model.record(histories[i - 7], p))
      }
    }
  }
  for (const r of Object.values(groups)) {
    r.precision = percent(r.correct, r.issued)
    r.recall = percent(r.correct, r.positive)
    r.f1 = percent(2 * r.correct, r.issued + r.positive)
    r.accuracy = percent(r.correct + r.emptyCorrect, r.n)
  }
  return { accuracy, skip, ...groups }
}
console.log(
  JSON.stringify(
    {
      timed,
      inside,
      duplicates,
      segments: tracks.length,
      samples: tracks.flat().length,
      assumptions: [5, 10, 25].map((a) => ({ previous: run(previous, a), live: run(live, a) })),
    },
    null,
    2,
  ),
)

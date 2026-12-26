// Does a rider hear the spoken warning in time? Simulated GPS, the real warning code.
// Usage: npm run voice   (writes docs/results/live-voice.json, under a minute)
import { writeFileSync } from 'node:fs'
import { estimate, prioritize, record } from '../src/approach.ts'
import { stopping } from '../src/engine.ts'
import { listen, silent } from '../src/liveVoice.ts'

const speechMs = 3500 // Time to say one line. An assumption, not measured on a phone.
const ridesPerCell = 400
let seed = 20261227
const rand = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 2 ** 32
}
const normal = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand())

/** One ride past one place. Errors in GPS drift slowly, as they do on a real receiver. */
function ride({ kph, accuracy, place, cut }) {
  const v = kph / 3.6
  const from = 2000 + rand() * 500
  const segment = Math.floor((from + 700) / 50)
  // Riders reported the 50 m segment. The hazard itself is somewhere inside it.
  const spot = { key: 's', m: segment * 50 + 25, kind: 'Pothole', count: 3, confirmed: true }
  const truth = segment * 50 + rand() * 50
  const behind = place === 'behind'
  if (behind) spot.m = Math.floor((from - 60 - accuracy) / 50) * 50 - 25
  const seconds = Math.ceil((700 + 250) / v)
  const cutFrom = cut ? Math.floor(rand() * (seconds / 2)) + 6 : Infinity
  let drift = normal() * (accuracy / 2)
  let track = []
  let memory = silent
  const lines = []
  for (let s = 0; s <= seconds; s++) {
    const t = s * 1000
    drift = 0.9 * drift + Math.sqrt(1 - 0.81) * normal() * (accuracy / 2)
    if (s < cutFrom || s >= cutFrom + cut)
      track = record(track, { t, m: from + v * s + drift, accuracy, speed: v })
    if (track.length && t - track.at(-1).t > 10000) track = []
    const w = prioritize([spot], track, t)
    const { dir, m } = estimate(track, t)
    const heard = listen(memory, {
      now: t,
      fixAt: track.at(-1)?.t ?? null,
      offRoad: false,
      dir,
      speed: v,
      m,
      ahead: w.ahead,
      reportsAge: null,
    })
    memory = heard.memory
    if (heard.say) lines.push({ ...heard.say, t, at: from + v * s })
  }
  const calls = lines.filter((l) => l.kind === 'hazard')
  const brakeAt = truth - stopping(kph, false)
  return {
    inTime: calls.some((l) => l.at + v * (speechMs / 1000) <= brakeAt),
    calls: calls.length,
    wrong: behind ? calls.length : calls.filter((l) => l.at > truth + 25).length,
    lost: lines.some((l) => l.kind === 'gps-lost'),
  }
}
const cells = []
for (const kph of [20, 30, 40, 50, 60])
  for (const accuracy of [5, 10, 20, 35, 50]) {
    const ahead = Array.from({ length: ridesPerCell }, () => ride({ kph, accuracy, place: 'ahead' }))
    const behind = Array.from({ length: ridesPerCell }, () =>
      ride({ kph, accuracy, place: 'behind' }),
    )
    const cut = Array.from({ length: ridesPerCell }, () =>
      ride({ kph, accuracy, place: 'ahead', cut: 14 }),
    )
    cells.push({
      kph,
      accuracyM: accuracy,
      rides: ridesPerCell,
      heardInTime: ahead.filter((r) => r.inTime).length,
      silent: ahead.filter((r) => !r.calls).length,
      mostLines: Math.max(...ahead.map((r) => r.calls)),
      ridesWithLineAfterPassing: ahead.filter((r) => r.wrong).length,
      ridesWarnedOfHazardBehind: behind.filter((r) => r.wrong).length,
      toldThatGpsWasCut: cut.filter((r) => r.lost).length,
      heardInTimeDespiteCut: cut.filter((r) => r.inTime).length,
    })
  }
const sum = (key, list = cells) => list.reduce((n, c) => n + c[key], 0)
const total = {
  rides: sum('rides'),
  heardInTime: sum('heardInTime'),
  silent: sum('silent'),
  mostLines: Math.max(...cells.map((c) => c.mostLines)),
  ridesWithLineAfterPassing: sum('ridesWithLineAfterPassing'),
  ridesWarnedOfHazardBehind: sum('ridesWarnedOfHazardBehind'),
  toldThatGpsWasCut: sum('toldThatGpsWasCut'),
  heardInTimeDespiteCut: sum('heardInTimeDespiteCut'),
}
writeFileSync(
  'docs/results/live-voice.json',
  `${JSON.stringify({ kind: 'simulated', note: 'Simulated GPS on a straight road, one confirmed hazard, dry surface. A line counts as in time when it ends before braking must start. GPS cut: 14 s.', speechMs, total, cells }, null, 2)}\n`,
)
console.table(cells)
console.log(total)

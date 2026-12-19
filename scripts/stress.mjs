import { heading, record } from '../src/approach.ts'
let seed
function rand() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 2 ** 32
}
const noise = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand())
// Sensitivity check on a straight road with independent along-road jitter,
// no speed sensor and the same noise on stationary and moving examples.
// Count direction calls independent of report availability.
const rows = []
for (const initialSeed of [993847, 20270109]) {
  seed = initialSeed
  for (const accuracy of [10, 25, 32]) {
    let moving = 0,
      stop = 0,
      gap = 0,
      stopgap = 0
    for (let j = 0; j < 5000; j++) {
      const sign = j % 2 === 0 ? 1 : -1
      const v = sign * (5 + rand() * 16)
      const pair = Array.from({ length: 9 }, (_, i) => ({
        t: i * 1000,
        accuracy,
        m: 3000 + (noise() * accuracy) / 2,
      }))
      const riding = pair.map((p, i) => ({ ...p, m: p.m + (i - 8) * v }))
      if (heading(pair.reduce(record, []), 8000)) stop++
      if (heading(riding.reduce(record, []), 8000) === sign) moving++
      const last = { t: 15000, m: 3000 + (noise() * accuracy) / 2, accuracy }
      if (heading(record(pair.reduce(record, []), last), 15000)) stopgap++
      if (
        heading(record(riding.reduce(record, []), { ...last, m: last.m + 7 * v }), 15000) === sign
      )
        gap++
    }
    rows.push({
      seed: initialSeed,
      accuracy,
      trialsPerCondition: 5000,
      falseMotion: stop,
      correctMotion: moving,
      falseMotionAfterGap: stopgap,
      correctMotionAfterGap: gap,
    })
  }
}
console.log(JSON.stringify(rows, null, 2))

// The original score at t=0 stands. Separately measure the delay until a
// streaming receiver recognizes a change. Only the scorer reads the future.
import { readFileSync } from 'node:fs'
import * as before from './reference/approach-8ff483b.ts'
import * as live from '../src/approach.ts'

function replay(model, series) {
  let track = []
  return series.map(([t, m]) => {
    track = model.record(track, { m, t, accuracy: 10 })
    return model.heading(track, t)
  })
}
function observe(predictions, i, direction) {
  const outputs = predictions.slice(i, i + 6)
  const first = outputs.indexOf(direction)
  const confirmed = outputs.findIndex((d, k) => d === direction && outputs[k - 1] === d)
  return {
    outputs,
    firstSecond: first < 0 ? null : first,
    confirmedBy: confirmed < 0 ? null : confirmed,
  }
}

const events = []
for (const file of ['nh16', 'nh16-development', 'nh16-holdout']) {
  const { tracks } = JSON.parse(readFileSync(new URL(`../data/${file}.json`, import.meta.url)))
  for (const [segment, series] of tracks.entries()) {
    const past = replay(before, series)
    const current = replay(live, series)
    for (let i = 5; i + 5 < series.length; i++) {
      const [t, m] = series[i]
      if (t - series[i - 5][0] !== 5000 || series[i + 5][0] - t !== 5000) continue
      const incoming = m - series[i - 5][1]
      const outgoing = series[i + 5][1] - m
      if (Math.min(Math.abs(incoming), Math.abs(outgoing)) < 15 || incoming * outgoing >= 0)
        continue
      // Report real elapsed seconds only for 1 Hz data.
      const offsets = series.slice(i, i + 6).map((p) => p[0] - t)
      if (offsets.some((dt, k) => dt !== k * 1000)) throw new Error('Irregular reversal sampling')
      const target = Math.sign(outgoing)
      events.push({
        file,
        segment,
        index: i,
        target,
        before: observe(past, i, target),
        live: observe(current, i, target),
      })
    }
  }
}
console.log(JSON.stringify(events, null, 2))

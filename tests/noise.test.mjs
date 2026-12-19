import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { estimate, heading, prioritize, record } from '../src/approach.ts'
function track(values, accuracy = 10) {
  return values.map((m, i) => Object.freeze({ m, t: i * 1000, accuracy })).reduce(record, [])
}
const mirror = (values, sign) => values.map((m) => 3000 + sign * m)
test('noisy endpoint correction is bounded, local to ranking and symmetric', () => {
  for (const sign of [1, -1]) {
    const readings = track(mirror([0, 30, 40, 20, 50, 80, 50, 80, 120], sign), 32)
    const original = structuredClone(readings)
    const report = { m: 3000 + 175 * sign, confirmed: true }
    const result = prioritize([report], readings, 8000)
    assert.equal(result.ahead, report)
    assert.equal(result.dir, sign)
    assert.equal(result.margin, 57)
    assert.ok(Math.abs(result.m - readings.at(-1).m) <= 16)
    assert.deepEqual(readings, original)
    for (const offset of [57, 501]) {
      const tooCloseOrFar = { m: result.m + offset * sign, confirmed: true }
      assert.equal(prioritize([tooCloseOrFar], readings, 8000).ahead, undefined)
    }
  }
})

test('a spike, jitter and a reported stop do not establish a noisy direction', () => {
  for (const values of [
    [0, 0, 0, 0, 0, 0, 0, 0, 33],
    [0, -6, 12, -15, -6, 5, 9, 11, -5],
  ]) {
    assert.equal(heading(track(values, 32), 8000), 0)
  }
  const moving = track([0, 30, 40, 20, 50, 80, 50, 80, 120], 32)
  const stopped = record(moving, { t: 9000, m: 113, speed: 0, accuracy: 32 })
  assert.deepEqual(estimate(stopped, 9000), { dir: 0, m: 113 })
})

test('a stale or absent reading suppresses proximity and directional warnings', () => {
  const readings = track([0, 10, 20, 30])
  const spot = { confirmed: true, m: 155 }
  assert.equal(prioritize([spot], readings, 3000).ahead, spot)
  for (const [series, now] of [
    [readings, 8001],
    [readings, Number.NaN],
    [[], 0],
  ]) {
    const result = prioritize([spot], series, now)
    assert.equal(result.ahead, undefined)
    assert.equal(result.nearby, undefined)
    assert.equal(result.dir, 0)
  }
})

test('short gaps on a smooth low-speed trace use the measured anchor in both directions', () => {
  for (const sign of [1, -1]) {
    const readings = track(mirror([0, 1, 2, 3, 4, 5, 6, 7], sign))
    const next = (m) =>
      heading(record(readings, { t: 14000, m: 3000 + m * sign, accuracy: 10 }), 14000)
    assert.equal(heading(readings, 13999), 0)
    assert.equal(next(20), sign)
    assert.equal(next(9), 0)
    assert.equal(next(-8), 0)
  }
})

test('noisy outage needs returned evidence consistent with the pre-gap slope', () => {
  for (const sign of [1, -1]) {
    const readings = track(mirror([0, 28, 15, 47, 40, 29, 65, 48, 88], sign), 32)
    const next = (m, t = 15000) =>
      heading(record(readings, { t, m: 3000 + m * sign, accuracy: 32 }), t)
    assert.equal(next(119), sign)
    assert.equal(next(89), 0)
    assert.equal(next(-10), 0)
    assert.equal(next(119, 18001), 0)
  }
})

test('opposite future labels can share exactly the same observed movement', () => {
  const prefix = track([0, 10, 20, 30, 40, 50, 60])
  const forecast = (suffix) =>
    suffix.reduce((series, m, i) => record(series, { m, t: (i + 7) * 1000, accuracy: 10 }), prefix)
  const outward = forecast([70, 80]),
    returning = forecast([50, 40])
  assert.deepEqual(outward.slice(0, -2), returning.slice(0, -2))
  assert.equal(heading(outward, 8000), 1)
  assert.equal(heading(returning, 8000), -1)
  assert.equal(heading(prefix, 6000), 1)
})

test('all seven NH 16 reversal windows have two consecutive matching updates by five seconds', () => {
  const audit = fileURLToPath(new URL('../scripts/reversals.mjs', import.meta.url))
  const events = JSON.parse(execFileSync(process.execPath, ['--experimental-strip-types', audit]))
  assert.equal(events.length, 7)
  for (const { target, live } of events) {
    assert.ok(live.firstSecond !== null && live.firstSecond <= 4)
    assert.ok(live.confirmedBy !== null && live.confirmedBy <= 5)
    assert.deepEqual(live.outputs.slice(live.confirmedBy - 1, live.confirmedBy + 1), [
      target,
      target,
    ])
  }
})

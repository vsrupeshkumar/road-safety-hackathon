import { test } from 'node:test'
import assert from 'node:assert/strict'
import { approach, heading, record } from '../src/approach.ts'
const series = (values, accuracy = 8) =>
  values.map((m, i) => ({ t: i * 1000, m, accuracy })).reduce(record, [])
const reports = [2825, 3075].map((m) => ({ m, confirmed: true }))

test('one backwards fix cannot mask the next confirmed report in either direction', () => {
  const track = series([2828, 2840, 2850, 2862, 2878, 2884, 2904, 2900])
  assert.equal(heading(track, 7000), 1)
  assert.equal(
    heading(
      track.map((p) => ({ ...p, m: 5800 - p.m })),
      7000,
    ),
    -1,
  )
  for (const dir of [1, -1]) {
    const pick = approach([...reports, { m: 2900 + dir * 50, confirmed: false }], 2900, 8, dir)
    assert.equal(pick.ahead, reports[dir > 0 ? 1 : 0])
    assert.equal(pick.nearby, undefined)
  }
})

test('unknown motion gives a neutral proximity cue and overlaps stay visible', () => {
  assert.equal(approach(reports, 2900, 8, 0).nearby, reports[0])
  assert.equal(approach(reports, 2900, 8, 0).ahead, undefined)
  assert.deepEqual(approach(reports, 2858, 8, 1), {
    nearby: reports[0],
    ahead: reports[1],
    margin: 33,
  })
  assert.equal(approach(reports, 2324, 8, 1).ahead, undefined)
  assert.equal(approach(reports, 2325, 8, 1).ahead, reports[0])
  assert.equal(approach(reports, 3200, 8, 1).ahead, undefined)
})

test('stops, gaps, bad accuracy, implausible jumps and stale fixes cannot claim direction', () => {
  const a = series([0, 12, 24, 36])
  const p = { t: 4000, accuracy: 8, m: 48 }
  for (const opt of [{ speed: 0 }, { t: 9000 }, { accuracy: 55 }, { m: 200 }]) {
    assert.equal(heading(record(a, { ...p, ...opt }), opt.t ?? 4000), 0)
  }
  assert.equal(heading(a, 8001), 0)
  assert.equal(heading(series([0, 10, 20, 30, 40, 50], 40), 5000), 0)
  assert.equal(heading(series([0, 10, 20, 30, 40, 40, 40, 40]), 7000), 0)
  assert.equal(record(a, { ...p, t: 1500 }), a)
})

test('a U-turn neutralizes the first conflicting fix and switches on the second', () => {
  const u = [0, 10, 20, 30, 40, 50, 40, 30]
  assert.equal(heading(series(u.slice(0, -1)), 6000), 0)
  assert.equal(heading(series(u), 7000), -1)
  assert.equal(heading(series(u.map((x) => 500 - x)), 7000), 1)
  assert.equal(heading(series([...u, 20, 10, 0, -10]), 11000), -1)
})

test('fast sensors keep at most 17 fixes in memory', () => {
  let track = []
  for (let t = 0; t < 30000; t += 10) track = record(track, { m: t / 100, t, accuracy: 10 })
  assert.ok(track.length <= 17)
  assert.equal(heading(track, 30000), 1)
})

test('strong sustained reversal can switch promptly without waiting for the whole window', () => {
  assert.equal(heading(series([0, 18, 36, 54, 72, 90, 108, 90, 72]), 8000), -1)
  assert.equal(heading(series([0, 18, 36, 54, 72, 90, 108, 126, 95]), 8000), 0)
})

test('clear displacement restores direction on the first fix and remains stable', () => {
  let t = series([0, 10, 20, 30])
  for (const i of [10, 11, 12]) {
    t = record(t, { m: i * 10, t: i * 1000, accuracy: 8 })
    assert.equal(heading(t, i * 1000), 1)
  }
})

test('a short gap is not a license to extrapolate, contradict a trend, or revive a stale fix', () => {
  for (const sign of [1, -1]) {
    const prior = series([0, 12, 25].map((x) => sign * x))
    const next = (m, t = 9000, speed = null) =>
      heading(record(prior, { t, m: m * sign, accuracy: 10, speed }), t)
    assert.equal(heading(prior, 8999), 0)
    assert.equal(next(105), sign)
    assert.equal(next(32), 0)
    assert.equal(next(-40), 0)
    assert.equal(next(105, 12001), 0)
    assert.equal(next(105, 9000, 0), 0)
    assert.equal(next(900), 0)
  }
})

test('after a contradictory outage, new evidence can establish the reverse direction', () => {
  let track = series([0, 12, 24, 36])
  for (const [t, m, expected] of [
    [10000, 0, 0],
    [11000, -10, 0],
    [12000, -20, -1],
  ]) {
    track = record(track, { t, m, accuracy: 8 })
    assert.equal(heading(track, t), expected)
  }
})

test('repeated fixes after stopping support departure, jitter does not', () => {
  assert.equal(heading(series([0, 0, 0, 0, 0, 0, 0, 2, 6]), 8000), 1)
  assert.equal(heading(series([0, 0, 1, -1, 0, -2, 1, 2, 1]), 8000), 0)
  assert.equal(heading(series([0, 10, 20, 30, 40, 48, 52, 55, 56]), 8000), 0)
})

test('the approach ranking follows a reversal without exposing a stale behind warning', () => {
  const path = [2852, 2864, 2876, 2888, 2900, 2912, 2924, 2912, 2900]
  const track = series(path)
  const dir = heading(track, 8000)
  assert.equal(approach(reports, 2900, 8, dir).ahead, reports[0])
  assert.equal(heading(track, 13001), 0)
})

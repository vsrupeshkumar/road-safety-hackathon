import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import {
  step,
  initial,
  hazards,
  forecast,
  stopping,
  pressureForecast,
  classify,
  pack,
  mergePack,
  checkMs,
  response,
} from '../src/engine.ts'
import { startM, lengthM, match, position, location, distance } from '../src/route.ts'
const t = 1760000000000
const vote = (rider, delta = 0, m = 535) => ({ kind: 'Pothole', m, rider, at: t + delta })
const shock = (signal = { before: 48, g: 4.8, lean: 73, speed: 0 }) => ({
  type: 'shock',
  signal,
  id: randomUUID(),
})
const fresh = () => initial(t)
const tick = (seconds) => ({ type: 'tick', seconds })

test('quorum uses unique riders in the same segment and direction of travel', () => {
  const list = [vote(1), vote(1), vote(2), vote(3, 0, 550)]
  assert.equal(
    hazards(list, t).some((h) => h.confirmed),
    false,
  )
  list.push(vote(3))
  assert.equal(hazards(list, t)[0].count, 3)
  assert.equal(hazards(list, t)[0].confirmed, true)
  const v = forecast(fresh(), t)
  assert.deepEqual(
    v.ahead.map((h) => h.m),
    [3330, 4870],
  )
})
test('15 minute evidence window, unordered input, expiry and invalid inputs', () => {
  const reports = [vote(1), vote(3, -900000), vote(2, -1)]
  assert.ok(hazards(reports, t)[0].confirmed)
  assert.deepEqual(hazards(reports, t + 3600000), [])
  assert.equal(hazards([...reports, vote(1, 3599999)], t + 3600001)[0].confirmed, false)
  assert.equal(hazards([vote(3, -900001), vote(1), vote(2)], t)[0].confirmed, false)
  assert.deepEqual(hazards([vote(1, 10), vote(NaN), vote(2, 0, -3)], t), [])
})
test('report file merge is idempotent and rejects malformed evidence atomically', () => {
  const before = [vote(1), vote(2)]
  const a = pack([vote(3), vote(2)], t)
  const merged = mergePack(before, a, t)
  assert.equal(merged.added, 1)
  assert.equal(mergePack(merged.result, a, t).added, 0)
  assert.ok(hazards(merged.result, t)[0].confirmed)
  assert.throws(() => mergePack(before, a.replace('nh16', 'nh44'), t))
  assert.throws(() => mergePack(before, pack([vote(0)], t), t))
  assert.throws(() => mergePack(before, a, t - 1))
  assert.equal(before.length, 2)
})
test('a parked drop, a pothole and a sliding fall diverge', () => {
  assert.equal(classify({ g: 4, lean: 85, before: 1, speed: 0 }), 'parked')
  assert.equal(classify({ g: 3, lean: 5, before: 50, speed: 41 }), 'bump')
  assert.equal(classify({ g: 1.8, lean: 60, before: 20, speed: 2 }), 'check')
  assert.equal(classify({ g: NaN, lean: 65, before: 31, speed: 0 }), 'invalid')
})
test('bump cannot suppress a subsequent fall, OK cancels before deadline', () => {
  const s = step(fresh(), shock({ before: 48, g: 3.1, lean: 5, speed: 40 }), t)
  assert.equal(s.check, null)
  const c = step(s, shock(), t + 1)
  assert.ok(c.check)
  const cancelled = step(c, { type: 'ok' }, t + checkMs)
  assert.equal(step(cancelled, tick(12), t + checkMs + 1).cases.length, 0)
})
test('a reloaded deadline produces one record even with a late OK or duplicated tick', () => {
  const c = step({ ...fresh(), rate: 8, playing: true }, shock(), t)
  const paused = step(c, tick(10), t + 11999)
  assert.equal(paused.m, startM)
  assert.equal(paused.cases.length, 0)
  const expired = step(JSON.parse(JSON.stringify(paused)), { type: 'ok' }, t + 12000)
  const replayed = step(expired, tick(1), t + 13000)
  assert.equal(replayed.cases.length, 1)
  const a = { type: 'ack', id: c.check.id }
  const received = step(replayed, a, t + 14000)
  assert.equal(step(received, a, t + 15000), received)
  assert.equal(received.cases[0].received, true)
})
test('a restart retains the unsent record, a new fall has a fresh identity', () => {
  let s = step(step(fresh(), shock(), t), tick(0), t + 12000)
  s = step(step(s, { type: 'close' }, t + 13000), { type: 'rewind' }, t + 14000)
  s = step(step(s, shock(), t + 15000), tick(0), t + 28000)
  assert.equal(new Set(s.cases.map((c) => c.packet.id)).size, 2)
})
test('stopping distance monotonic over 0–130 km/h for dry and wet assumptions', () => {
  for (let v = 0; v <= 130; v++) {
    assert.ok(stopping(v, true) >= stopping(v, false))
    assert.ok(stopping(v + 1, false) >= stopping(v, false))
  }
  assert.deepEqual([stopping(48, false), stopping(30, false), stopping(48, true)], [40, 21, 55])
})
test('approach threshold fires once and changes with road surface', () => {
  const s = step({ ...fresh(), playing: true, wet: true }, tick(30), t)
  assert.equal(s.logs[0].title, 'Pothole approaching')
  assert.equal(step(s, tick(0.1), t + 10).logs.length, s.logs.length)
  const dry = step({ ...fresh(), playing: true }, tick(30), t)
  assert.equal(dry.logs[0].title, 'Pothole confirmed')
})
test('slow leak predicts forced hold, spike rejected, repair resets trend', () => {
  let r = step({ ...fresh(), playing: true }, { type: 'leak' }, t)
  assert.equal(pressureForecast([32, 12, 32], 2200), null)
  assert.ok(forecast(r, t).tyre.risk)
  r = step(r, tick(100), t + 100000)
  assert.equal(r.speed, 0)
  assert.ok(Math.abs(r.m - startM - 967) < 2)
  assert.equal(forecast(step(r, { type: 'resume' }, t + 101000), t).tyre.risk, false)
})
test('route is continuous and bounded, and unavailable resources are skipped', () => {
  assert.match(location(startM), /^20\.28\d+, 85\.81/)
  for (let i = 1; i < lengthM; i++)
    assert.ok(distance(position(i - 1).point, position(i).point) < 1.01)
  assert.equal(match(startM, []), undefined)
  const result = response({ m: startM })
  assert.ok(result.unit.available && result.centre.level === 2 && result.centre.available)
  const end = step({ ...fresh(), playing: true }, tick(10000), t)
  assert.equal(end.m, lengthM)
  assert.equal(end.playing, false)
})

test('a report rounded to the current metre does not create a zero-distance warning', () => {
  const r = {
    ...fresh(),
    m: 2810.8,
    reports: [vote(1, 0, 2811), vote(2, 0, 2811), vote(3, 0, 2811)],
  }
  assert.equal(forecast(r, t).ahead.length, 0)
})

test('a returning voter keeps one vote and refreshes the time of a current quorum', () => {
  const reports = [vote(1), vote(2), vote(3), vote(1, 5000)]
  const [h] = hazards(reports, t + 3601000)
  assert.equal(h.count, 3)
  assert.equal(h.last, t + 5000)
  assert.ok(h.confirmed)
})

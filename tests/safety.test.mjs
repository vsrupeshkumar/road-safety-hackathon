import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import {
  brakingAt,
  checkMs,
  classify,
  forecast,
  hazards,
  initial,
  mergePack,
  pack,
  seekBounds,
  step,
} from '../src/engine.ts'
import { lengthM } from '../src/route.ts'

const now = 1760000000000
const vote = (rider, m = 530, at = now) => ({ rider, m, at, kind: 'Pothole' })
const tick = (seconds) => ({ type: 'tick', seconds })
const fall = { before: 48, speed: 0, lean: 74, g: 4 }

test('a repeated incident cannot reopen a closed handoff or duplicate a pending upload', () => {
  const action = { type: 'shock', signal: fall, id: randomUUID() }
  const check = step(initial(now), action, now)
  const due = step(check, { type: 'rewind' }, now + checkMs)
  assert.equal(due.active, action.id)
  assert.equal(due.cases.length, 1)
  const closed = step(due, { type: 'close' }, now + checkMs + 1)
  assert.equal(step(closed, action, now + checkMs + 2), closed)
})

test('rewind preserves chronology after a delayed receipt and keeps every unsent drill', () => {
  const cases = Array.from({ length: 22 }, (_, i) => ({
    packet: { id: randomUUID(), at: now - i * 20000, g: 4, lean: 75, m: 500 },
    received: i < 20,
  }))
  const reset = step({ ...initial(now), cases }, { type: 'rewind' }, now)
  const ack = step(reset, { type: 'ack', id: cases[20].packet.id }, now + 1)
  const replay = step(ack, { type: 'rewind' }, now + 2)
  assert.deepEqual(replay.cases, [...cases.slice(0, 20), cases[21]])
})

test('missing or out-of-range telemetry cannot create an unsendable handoff', () => {
  for (const signal of [
    { ...fall, g: 31 },
    { before: 48, speed: 0, lean: 81 },
  ]) {
    assert.equal(classify(signal), 'invalid')
  }
})

test('replay ignores invalid clocks and out-of-order tyre actions', () => {
  const ride = { ...initial(now), playing: true }
  for (const action of [tick(NaN), tick(Infinity), { type: 'stop' }, { type: 'resume' }]) {
    assert.equal(step(ride, action, now), ride)
  }
  const leaking = step(ride, { type: 'leak' }, now)
  assert.equal(step(leaking, { type: 'resume' }, now), leaking)
  const stopped = step(leaking, { type: 'stop' }, now)
  assert.equal(step(stopped, { type: 'stop' }, now), stopped)
  assert.equal(step(stopped, { type: 'resume' }, now).leakAt, null)
})

test('fractional replay ticks cannot move the predicted 25 psi point past the destination', () => {
  for (const remaining of [966, 967, 968]) {
    let ride = step(
      { ...initial(now), m: lengthM - remaining, playing: true },
      { type: 'leak' },
      now,
    )
    const { end } = seekBounds(ride)
    assert.equal(end, Math.min(lengthM, ride.m + 967))
    for (let i = 0; i < 10; i++) {
      ride = step(ride, tick(0.2), now)
      const tyre = forecast(ride, now).tyre
      assert.equal(tyre.risk, remaining >= 967)
      if (tyre.risk) assert.equal(tyre.distance, Math.ceil(end - ride.m))
    }
    const held = step(ride, tick(120), now)
    assert.equal(held.m, end)
    assert.equal(held.speed, 0)
    assert.equal(held.logs[0].title, remaining >= 967 ? 'Tyre threshold reached' : 'Ride complete')
  }
})

test('scrubbing and playback log the same stop exactly once', () => {
  const ride = { ...initial(now), playing: true }
  for (const state of [ride, step(ride, { type: 'leak' }, now)]) {
    const play = step(state, tick(1000), now)
    const seek = { type: 'seek', m: lengthM }
    const scrub = step(state, seek, now)
    assert.equal(scrub.m, play.m)
    assert.deepEqual(scrub.logs[0], play.logs[0])
    assert.deepEqual(step(scrub, seek, now).logs, scrub.logs)
  }
})

test('invalid and duplicate local votes cannot hide behind an existing hazard', () => {
  const ride = { ...initial(now), reports: [vote(1)] }
  for (const report of [vote(0), vote(2, 530.5), vote(2, 530, now + 1), vote(1)]) {
    assert.equal(step(ride, { type: 'report', report }, now), ride)
  }
})

test('two peers converge on the same location when a rider reports twice at one timestamp', () => {
  const one = [vote(1, 500), vote(2)]
  const two = [vote(1, 549), vote(3)]
  const combine = (a, b) => hazards(mergePack(a, pack(b, now), now).result, now)
  assert.deepEqual(combine(one, two), combine(two, one))
})

test('the oldest possible corroboration expires without occupying offline report capacity', () => {
  const oldest = vote(1, 530, now - 75 * 60000)
  const proof = [oldest, vote(2, 530, now - 60 * 60000), vote(3, 530, now - 60 * 60000)]
  assert.equal(hazards(proof, now - 1)[0].confirmed, true)
  assert.deepEqual(hazards(proof, now), [])
  assert.deepEqual(JSON.parse(pack([oldest], now)).reports, [])
  assert.equal(mergePack([], pack([oldest], now - 1), now).added, 0)
  const expired = Array.from({ length: 1000 }, (_, i) => vote(1, i, oldest.at))
  assert.deepEqual(mergePack(expired, pack([vote(1)], now), now).result, [vote(1)])
})

test('the five-second warning uses the same crossing as the timer and event log', () => {
  for (const speed of [15, 30, 36, 48]) {
    for (const wet of [true, false]) {
      const ride = { ...initial(now), speed, wet, playing: true }
      const { ahead, stop } = forecast(ride, now)
      const m = ahead[0].m - stop - (5 * speed) / 3.6 - 0.01
      const before = { ...ride, m }
      assert.ok(brakingAt(speed, wet, ahead[0].m - m).timeLeft > 5)
      assert.equal(forecast(before, now).urgent, false)
      const after = step(before, tick(0.01), now)
      assert.equal(forecast(after, now).urgent, true)
      assert.equal(after.logs[0].title, 'Pothole approaching')
      assert.equal(step(after, tick(0.01), now).logs.length, after.logs.length)
    }
  }
})

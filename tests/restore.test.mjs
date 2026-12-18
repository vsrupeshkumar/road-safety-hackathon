import assert from 'node:assert/strict'
import { test } from 'node:test'
import { initial, step } from '../src/engine.ts'
import { recoverRide } from '../src/rideStorage.ts'
import { lengthM } from '../src/route.ts'

const now = Date.UTC(2026, 11, 18)
const packet = {
  id: '51da405a-f336-4dbb-a6d8-591e82d745e8',
  at: now - 15343,
  g: 4.2,
  lean: 71,
  m: 137,
}
const restore = (changes) => recoverRide(JSON.stringify({ ...initial(now), ...changes }), now)

test('a corrupted saved ride cannot freeze replay or discard a separate valid drill', () => {
  const { ride, repaired } = restore({
    m: -50,
    rate: 90,
    speed: 0,
    offline: true,
    playing: true,
    active: 'missing',
    check: { ...packet, lean: 33 },
    cases: [
      {},
      null,
      { packet, received: 'false' },
      { packet: { ...packet, m: lengthM + 1 }, received: true },
    ],
    logs: [{ category: 'Unknown category' }],
    reports: [null],
  })
  assert.equal(repaired, true)
  assert.deepEqual(ride.cases, [{ packet, received: false }])
  assert.equal(ride.active, null)
  assert.equal(ride.check, null)
  assert.equal(ride.offline, true)
  assert.equal(ride.playing, false)
  assert.equal(step(ride, { type: 'play' }, now).playing, true)
  assert.deepEqual(ride.logs, [])
  assert.deepEqual(ride.reports, [])
})

test('duplicate local rows cannot suppress a pending handoff or restart the countdown', () => {
  const { ride } = restore({
    cases: [
      { packet, received: true },
      { packet, received: false },
      { packet, received: true },
    ],
    check: packet,
    active: packet.id,
  })
  assert.equal(ride.active, packet.id)
  assert.deepEqual(ride.cases, [{ packet, received: false }])
  assert.equal(ride.check, null)
})

test('reload preserves fractional inspection stop, limits and manual offline mode', () => {
  const input = { leakAt: 410.123, m: 1377.123, offline: true, speed: 0 }
  const { ride, repaired } = restore(input)
  assert.equal(repaired, false)
  assert.equal(ride.m, input.m)
  assert.equal(ride.speed, 0)
  assert.equal(ride.offline, true)
  assert.equal(step(ride, { type: 'resume' }, now).speed, 30)
  assert.equal(restore({ ...input, m: lengthM, speed: 48 }).ride.m, input.m)
  assert.equal(recoverRide(null, now).repaired, false)
  assert.equal(recoverRide('{', now).repaired, true)
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { advise, brakeFrame, reactionSeconds, safeSpeed, stopping } from '../src/engine.ts'

test('every replay speed ends at the forecast distance with no reverse motion', () => {
  for (const wet of [false, true]) {
    for (let kph = 0; kph <= 48; kph++) {
      const end = brakeFrame(kph, wet, Infinity)
      assert.equal(Math.ceil(end.metres), stopping(kph, wet))
      assert.equal(end.kph, 0)
      assert.equal(end.phase, 'Stopped')
      assert.deepEqual(brakeFrame(kph, wet, end.duration + 2), end)
      let previous = brakeFrame(kph, wet, 0)
      for (let i = 1; i <= 100; i++) {
        const frame = brakeFrame(kph, wet, (end.duration * i) / 100)
        assert.ok(frame.metres >= previous.metres && frame.kph <= previous.kph)
        previous = frame
      }
    }
  }
})
test('the 48 km/h bike travels 20 m while reacting and wet braking takes longer', () => {
  const start = brakeFrame(48, true, reactionSeconds)
  assert.equal(start.metres, 20)
  assert.equal(start.kph, 48)
  assert.equal(start.phase, 'Reacting')
  const wet = brakeFrame(48, true, reactionSeconds + 1)
  assert.equal(wet.phase, 'Braking')
  assert.ok(Math.abs(wet.kph - 38.64) < 0.0001)
  const dry = brakeFrame(48, false, Infinity)
  assert.equal(brakeFrame(48, true, dry.duration).phase, 'Braking')
  assert.equal(stopping(48, true) - stopping(30, true), 29)
})

test('the dashboard and braking margin use the same gap between metre marks', async () => {
  const { hazardDistance } = await import('../src/route.ts')
  const { forecast, initial, brakingAt } = await import('../src/engine.ts')
  const now = Date.now()
  const ride = initial(now)
  ride.m = 2854.25
  ride.wet = true
  const { ahead, stop, margin } = forecast(ride, now)
  const gap = ahead[0].m - ride.m
  assert.equal(hazardDistance(gap), '475 m')
  assert.equal(stop, 55)
  assert.equal(margin, 420)
  assert.equal(brakingAt(48, true, gap).reserve, margin)
  assert.equal(hazardDistance(0.7), '<1 m')
})

test('advice slows the rider only as far as needed and never recommends an unsafe speed', () => {
  for (const wet of [false, true]) {
    for (let gap = 0; gap <= 400; gap += 7) {
      const to = safeSpeed(wet, gap)
      assert.ok(stopping(to, wet) <= Math.floor(gap) || to === 0)
      if (to < 120) assert.ok(stopping(to + 1, wet) > Math.floor(gap))
    }
  }
  assert.deepEqual(advise(48, true, null), { kind: 'clear' })
  assert.equal(advise(0, false, 80).kind, 'stopped')
  assert.equal(advise(48, false, 200).kind, 'continue')
  const slow = advise(48, true, 40)
  assert.equal(slow.kind, 'slow')
  assert.ok(slow.to < 48 && slow.shortfall > 0)
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { attempt, brakingMotion, crossingDistance, practiceSpeeds } from '../src/practice.ts'
import { brakeFrame, reactionSeconds } from '../src/engine.ts'

test('practice replaces the forecast reaction time without double counting it', () => {
  for (const speed of practiceSpeeds) {
    for (const wet of [false, true]) {
      const forecast = brakeFrame(speed, wet, Infinity)
      const run = attempt(speed, wet, reactionSeconds)
      assert.ok(Math.abs(run.total - forecast.metres) < 1e-8)
      assert.ok(Math.abs(run.duration + reactionSeconds - forecast.duration) < 1e-8)
      const quick = attempt(speed, wet, 0)
      assert.equal(quick.reaction, 0)
      assert.equal(quick.braking, run.braking)
      assert.ok(quick.reserve > run.reserve)
    }
  }
})
test('the moving motorcycle stops at the same point as the overhead comparison', () => {
  for (const speed of practiceSpeeds) {
    for (const wet of [false, true]) {
      for (const time of [0, 0.2, 0.9, 1.5, 2.75]) {
        const run = attempt(speed, wet, time)
        const first = brakingMotion(speed, wet, time, 0)
        assert.equal(first.gap, crossingDistance - run.reaction)
        let previous = first
        for (let step = 1; step <= 60; step++) {
          const next = brakingMotion(speed, wet, time, (step * run.duration) / 60)
          assert.ok(next.kph <= previous.kph && next.gap <= previous.gap)
          previous = next
        }
        const final = brakingMotion(speed, wet, time, Infinity)
        assert.ok(final.stopped)
        assert.ok(Math.abs(final.gap - run.reserve) < 1e-8)
        assert.equal(final.kph, 0)
      }
    }
  }
})
test('at 48 km/h a one-second reaction clears the dry crossing but overshoots in rain', () => {
  assert.ok(attempt(48, false, 1).reserve > 0)
  assert.ok(attempt(48, true, 1).reserve < 0)
  assert.ok(attempt(30, true, 1).reserve > 0)
})

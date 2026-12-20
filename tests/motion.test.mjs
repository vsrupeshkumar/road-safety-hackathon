import { test } from 'node:test'
import assert from 'node:assert/strict'
import { motionState, remember, speedOf, locateEvent } from '../src/motion.ts'

const T0 = 1_766_000_000_000
const fix = (s, m, speed, accuracy = 8, onRoute = true) => ({
  t: T0 + s * 1000,
  m,
  speed,
  accuracy,
  onRoute,
})
const build = (fixes) => fixes.reduce(remember, [])
const at = (s) => T0 + s * 1000

test('no fix, missing velocity and a lone numeric zero never unlock reporting', () => {
  assert.equal(motionState([], at(0)).canReport, false)
  assert.equal(motionState([], at(0)).state, 'UNKNOWN')
  // A single zero reading has no dwell.
  const one = build([fix(0, 100, 0)])
  assert.equal(motionState(one, at(0)).state, 'STOP_CANDIDATE')
  assert.equal(motionState(one, at(0)).canReport, false)
  // Null speed for 10 s is not enough: position-only needs 20 s.
  const nulls = build(Array.from({ length: 11 }, (_, i) => fix(i, 100, null)))
  const d = motionState(nulls, at(10))
  assert.equal(d.canReport, false)
  assert.equal(d.positionOnly, true)
})
test('browser speed normalisation treats −1, NaN and impossible values as unknown', () => {
  assert.equal(speedOf(-1), null)
  assert.equal(speedOf(Number.NaN), null)
  assert.equal(speedOf(Infinity), null)
  assert.equal(speedOf(300), null)
  assert.equal(speedOf(undefined), null)
  assert.equal(speedOf(0), 0)
})
test('fresh zero speed held over the dwell unlocks; a stale zero does not', () => {
  const parked = build(Array.from({ length: 10 }, (_, i) => fix(i, 200, 0)))
  assert.equal(motionState(parked, at(9)).state, 'STOPPED')
  assert.equal(motionState(parked, at(9)).canReport, true)
  // The same evidence 11 s later is stale.
  assert.equal(motionState(parked, at(20)).state, 'STALE')
  assert.equal(motionState(parked, at(20)).canReport, false)
  // A clock earlier than the fix is not trusted either.
  assert.equal(motionState(parked, at(7)).canReport, true)
  assert.equal(motionState(parked, at(9) - 4000 - 5000).state, 'STALE')
})
test('a brief traffic stop shorter than the dwell stays a candidate', () => {
  const moving = Array.from({ length: 10 }, (_, i) => fix(i, 100 + i * 10, 10))
  const halt = Array.from({ length: 5 }, (_, i) => fix(10 + i, 200, 0))
  const d = motionState(build([...moving, ...halt]), at(14))
  assert.equal(d.state, 'STOP_CANDIDATE')
  assert.ok(d.remainingMs > 0)
})
test('jitter at rest within accuracy still counts as stopped', () => {
  const jitter = [0, 2, -1, 3, 1, -2, 2, 0, 1, -1].map((dm, i) => fix(i, 500 + dm, 0.2, 10))
  assert.equal(motionState(build(jitter), at(9)).state, 'STOPPED')
})
test('motion despite a zero speed reading is moving', () => {
  const lying = Array.from({ length: 10 }, (_, i) => fix(i, 100 + i * 8, 0))
  const d = motionState(build(lying), at(9))
  assert.equal(d.state, 'MOVING')
  assert.equal(d.canReport, false)
})
test('strong movement immediately revokes a previous stop', () => {
  const parked = Array.from({ length: 10 }, (_, i) => fix(i, 200, 0))
  const go = build([...parked, fix(10, 203, 4)])
  assert.equal(motionState(go, at(10)).state, 'MOVING')
  // Hysteresis: 0.8 m/s keeps an existing stop but cannot start one.
  const creep = build([...parked, fix(10, 200, 0.8)])
  assert.equal(motionState(creep, at(10)).state, 'STOPPED')
  const fresh = build(Array.from({ length: 10 }, (_, i) => fix(i, 200, 0.8)))
  assert.notEqual(motionState(fresh, at(9)).state, 'STOPPED')
})
test('a GPS gap, an impossible jump or route departure clears stop evidence', () => {
  const parked = Array.from({ length: 10 }, (_, i) => fix(i, 200, 0))
  const gap = build([...parked, fix(16, 200, 0)])
  assert.equal(gap.length, 1)
  assert.equal(motionState(gap, at(16)).canReport, false)
  const jump = build([...parked, fix(10, 900, 0)])
  assert.equal(jump.length, 1)
  assert.equal(motionState(jump, at(10)).canReport, false)
  const off = build([...parked, fix(10, 200, 0, 8, false)])
  assert.equal(motionState(off, at(10)).state, 'UNKNOWN')
  const coarse = build([...parked, fix(10, 200, 0, 60)])
  assert.equal(motionState(coarse, at(10)).canReport, false)
})
test('recovery after a gap requires a new full dwell', () => {
  const parked = Array.from({ length: 10 }, (_, i) => fix(i, 200, 0))
  const after = Array.from({ length: 4 }, (_, i) => fix(20 + i, 200, 0))
  assert.equal(motionState(build([...parked, ...after]), at(23)).state, 'STOP_CANDIDATE')
  const longer = Array.from({ length: 9 }, (_, i) => fix(20 + i, 200, 0))
  assert.equal(motionState(build([...parked, ...longer]), at(28)).state, 'STOPPED')
})
test('position-only inference needs 20 s, ≤20 m accuracy and ≤4 m spread', () => {
  const still = build(Array.from({ length: 21 }, (_, i) => fix(i, 300 + (i % 2), null, 10)))
  assert.equal(motionState(still, at(20)).state, 'STOPPED')
  assert.equal(motionState(still, at(20)).positionOnly, true)
  const coarse = build(Array.from({ length: 21 }, (_, i) => fix(i, 300, null, 30)))
  assert.equal(motionState(coarse, at(20)).canReport, false)
  const drifting = build(Array.from({ length: 21 }, (_, i) => fix(i, 300 + i * 0.5, null, 10)))
  assert.equal(motionState(drifting, at(20)).canReport, false)
})
test('decision changes between opening a dialog and submitting', () => {
  const parked = Array.from({ length: 10 }, (_, i) => fix(i, 200, 0))
  assert.equal(motionState(build(parked), at(9)).canReport, true)
  const later = build([...parked, fix(10, 202, 0.5), fix(11, 215, 6)])
  assert.equal(motionState(later, at(11)).canReport, false)
})
test('a jolt is located near its own time, never at the later parking spot', () => {
  const ride = Array.from({ length: 6 }, (_, i) => fix(i, 1000 + i * 10, 10))
  assert.deepEqual(locateEvent(at(2.2), ride, at(6)), {
    status: 'located',
    m: 1020,
    method: 'nearest',
    fixAt: at(2),
  })
  // A 4 s bracketing gap on the same route interpolates.
  const gappy = [fix(0, 1000, 10), fix(4, 1040, 10)]
  const loc = locateEvent(at(2), gappy, at(5))
  assert.equal(loc.status, 'located')
  assert.equal(loc.m, 1020)
  assert.equal(loc.method, 'interpolated')
  // Waiting for a later fix, then giving up.
  assert.equal(locateEvent(at(3), [fix(0, 1000, 10)], at(4)).status, 'pending')
  assert.equal(locateEvent(at(3), [fix(0, 1000, 10)], at(20)).status, 'uncertain')
  // A 30 s gap is too long: the later fix where the rider parked is not used.
  const parkedLater = [fix(0, 1000, 10), fix(30, 1300, 0)]
  assert.equal(locateEvent(at(10), parkedLater, at(40)).status, 'uncertain')
  // Off-route bracket is not interpolated.
  const off = [fix(0, 1000, 10, 8, false), fix(4, 1040, 10, 8, false)]
  assert.equal(locateEvent(at(2), off, at(5)).status, 'uncertain')
})

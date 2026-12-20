import assert from 'node:assert/strict'
import test from 'node:test'
import { JoltDetector, fresh, keepMs } from '../src/jolt.ts'

// 50 Hz samples. Gravity is 9.81 on the chosen axis. noise is a smooth wobble in m/s².
function run(d, { seconds = 4, noise = 0.4, axis = 2, kph = 30, spikes = [], start = 0 }) {
  const found = []
  for (let i = 0; i < seconds * 50; i++) {
    const t = start + i * 20
    const wobble = noise * Math.sin(t / 37) + noise * 0.5 * Math.sin(t / 11)
    const spike = spikes.find((s) => Math.abs(s.at - t) < 10)?.size ?? 0
    const a = [0, 0, 0]
    a[axis] = 9.81 + wobble + spike
    const j = d.update(t, a, kph)
    if (j) found.push(j)
  }
  return found
}

test('a pothole-sized spike is found once and a smooth road is not a jolt', () => {
  assert.equal(run(new JoltDetector(), {}).length, 0)
  const found = run(new JoltDetector(), { spikes: [{ at: 3000, size: 9 }] })
  assert.equal(found.length, 1)
  assert.ok(found[0].peak > 6 && found[0].ratio > 4)
})

test('phone orientation does not matter', () => {
  for (const axis of [0, 1, 2]) {
    const found = run(new JoltDetector(), { axis, spikes: [{ at: 3000, size: 9 }] })
    assert.equal(found.length, 1, `axis ${axis}`)
  }
})

test('walking pace, missing speed and warm-up are ignored', () => {
  assert.equal(run(new JoltDetector(), { kph: 5, spikes: [{ at: 3000, size: 9 }] }).length, 0)
  assert.equal(run(new JoltDetector(), { kph: null, spikes: [{ at: 3000, size: 9 }] }).length, 0)
  assert.equal(run(new JoltDetector(), { spikes: [{ at: 300, size: 9 }] }).length, 0)
})

test('a rough road raises the bar, a small bump on it is not reported', () => {
  const rough = run(new JoltDetector(), { noise: 1.5, spikes: [{ at: 3000, size: 4 }] })
  assert.equal(rough.length, 0)
  const big = run(new JoltDetector(), { noise: 1.5, spikes: [{ at: 3000, size: 14 }] })
  assert.equal(big.length, 1)
})

test('a double hit within the cooldown counts once, two hits apart count twice', () => {
  const close = run(new JoltDetector(), {
    seconds: 5,
    spikes: [
      { at: 3000, size: 9 },
      { at: 3400, size: 9 },
    ],
  })
  assert.equal(close.length, 1)
  const apart = run(new JoltDetector(), {
    seconds: 6,
    spikes: [
      { at: 3000, size: 9 },
      { at: 5000, size: 9 },
    ],
  })
  assert.equal(apart.length, 2)
})

test('bad samples and repeated timestamps are rejected', () => {
  const d = new JoltDetector()
  assert.equal(d.update(Number.NaN, [0, 0, 9.8], 30), null)
  assert.equal(d.update(1000, [0, 0, Number.NaN], 30), null)
  d.update(2000, [0, 0, 9.8], 30)
  assert.equal(d.update(2000, [0, 0, 30], 30), null)
})

test('detections older than the vote window are dropped', () => {
  const now = 10 * keepMs
  const items = [
    { id: 'a', at: now - 1000, m: 1, kph: 20, peak: 5 },
    { id: 'b', at: now - keepMs - 1, m: 1, kph: 20, peak: 5 },
  ]
  assert.deepEqual(
    fresh(items, now).map((d) => d.id),
    ['a'],
  )
})

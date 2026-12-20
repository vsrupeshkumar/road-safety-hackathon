// Experimental research modules: behaviour on synthetic inputs with known answers.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { kalmanDirection, kalmanStep } from '../src/research/kalman.ts'
import { hmmDirection, hmmStep } from '../src/research/hmm.ts'
import { belief, betaCdf, betaQuantile } from '../src/research/beta.ts'
import { pageHinkleyDrop, poissonCusum } from '../src/research/changepoint.ts'
import { kaplanMeier } from '../src/research/survival.ts'
import { bandPass, denoise, haar, inverseHaar, mad, robustPeaks } from '../src/research/signal.ts'
import { smoothedRates } from '../src/research/rate.ts'
import { rng } from '../src/presets.ts'

const gauss = (r) => Math.sqrt(-2 * Math.log(r() || 1e-12)) * Math.cos(2 * Math.PI * r())
const track = (speed, n, sd, seed = 1) => {
  const r = rng(seed)
  return Array.from({ length: n }, (_, i) => ({ t: i * 1000, m: 1000 + speed * i + sd * gauss(r), accuracy: sd }))
}

test('Kalman recovers speed and direction, and abstains when parked', () => {
  let k = null
  for (const p of track(10, 30, 8)) k = kalmanStep(k, p)
  assert.ok(Math.abs(k.v - 10) < 2.5, `v=${k.v}`)
  assert.equal(kalmanDirection(k), 1)
  k = null
  for (const p of track(0, 30, 8, 2)) k = kalmanStep(k, p)
  assert.equal(kalmanDirection(k), 0)
  k = null
  for (const p of track(-8, 30, 8, 3)) k = kalmanStep(k, p)
  assert.equal(kalmanDirection(k), -1)
})

test('Kalman resets after a long gap instead of extrapolating', () => {
  let k = kalmanStep(null, { t: 0, m: 0, accuracy: 5 })
  k = kalmanStep(k, { t: 1000, m: 10, accuracy: 5 })
  k = kalmanStep(k, { t: 60000, m: 400, accuracy: 5 })
  assert.equal(k.v, 0)
  assert.equal(k.s, 400)
})

test('HMM direction: forward, back and stopped', () => {
  for (const [v, want, seed] of [[10, 1, 4], [-10, -1, 5], [0, 0, 6]]) {
    let h = null
    for (const p of track(v, 25, 6, seed)) h = hmmStep(h, p)
    assert.equal(hmmDirection(h), want, `v=${v}`)
  }
})

test('Beta belief decays with time and sides with recent denials', () => {
  const now = 120 * 60000
  const fresh = belief([{ at: now - 60000, present: true }, { at: now - 120000, present: true }, { at: now - 180000, present: true }], now)
  const stale = belief([{ at: 0, present: true }, { at: 60000, present: true }, { at: 120000, present: true }], now)
  assert.ok(fresh.mean > stale.mean)
  assert.ok(fresh.lower90 < fresh.mean)
  const denied = belief([{ at: now - 30 * 60000, present: true }, { at: now - 60000, present: false }, { at: now - 30000, present: false }], now)
  assert.ok(denied.mean < 0.5)
  assert.ok(Math.abs(betaCdf(0.5, 2, 2) - 0.5) < 1e-6)
  assert.ok(Math.abs(betaQuantile(0.5, 3, 3) - 0.5) < 1e-6)
  assert.ok(Math.abs(betaCdf(0.3, 1, 1) - 0.3) < 1e-6)
})

test('CUSUM alarms after a rate increase, not before; Page–Hinkley sees a drop', () => {
  const r = rng(9)
  const pois = (lam) => { let k = 0, p = Math.exp(-lam), s = p; const u = r(); while (u > s) { k++; p *= lam / k; s += p } return k }
  const counts = [...Array.from({ length: 60 }, () => pois(0.2)), ...Array.from({ length: 30 }, () => pois(2))]
  const alarms = poissonCusum(counts, 0.2, 2)
  assert.ok(alarms.length > 0)
  assert.ok(alarms[0] >= 58, `first alarm ${alarms[0]}`)
  const drop = pageHinkleyDrop([...Array(30).fill(3), ...Array(30).fill(0)], 0.1, 5)
  assert.ok(drop >= 30 && drop < 40, `drop at ${drop}`)
})

test('Kaplan–Meier handles censoring', () => {
  const km = kaplanMeier([
    { durationMin: 10, ended: true },
    { durationMin: 20, ended: true },
    { durationMin: 30, ended: false },
    { durationMin: 40, ended: true },
  ])
  assert.deepEqual(km.curve.map((c) => Math.round(c.survival * 1000) / 1000), [0.75, 0.5, 0])
  assert.equal(km.median, 20)
})

test('Haar round-trips, denoising keeps a bump, robust peaks ignore noise', () => {
  const xs = Array.from({ length: 64 }, (_, i) => Math.sin(i / 3))
  const { approx, details } = haar(xs, 3)
  for (const [i, x] of inverseHaar(approx, details).entries()) assert.ok(Math.abs(x - xs[i]) < 1e-9)
  const r = rng(11)
  const sig = Array.from({ length: 512 }, () => 0.4 * gauss(r))
  sig[300] += 9
  const clean = denoise(sig, 3)
  assert.ok(Math.abs(clean[300]) > 3)
  assert.deepEqual(robustPeaks(sig), [300])
  assert.ok(mad(sig) > 0.25 && mad(sig) < 0.6)
  const dc = bandPass(Array(400).fill(5), 50, 8)
  assert.ok(Math.abs(dc[399]) < 0.05)
})

test('Gamma–Poisson smoothing pulls tiny-exposure segments toward the mean', () => {
  const rows = [
    { id: 'busy', events: 50, exposure: 1000 },
    { id: 'quiet', events: 1, exposure: 2 },
    { id: 'mid', events: 10, exposure: 300 },
    { id: 'mid2', events: 20, exposure: 400 },
  ]
  const out = Object.fromEntries(smoothedRates(rows).map((r) => [r.id, r]))
  assert.ok(out.quiet.smoothed < out.quiet.raw)
  assert.ok(Math.abs(out.busy.smoothed - out.busy.raw) < 0.01)
})

// Compare experimental research modules with the shipped estimators on synthetic data.
// Usage: node --experimental-strip-types scripts/research.mjs
// Seeds 1-200 are synthetic tracks; nothing here is recorded on a road.
import { writeFileSync } from 'node:fs'
import { estimate, record } from '../src/approach.ts'
import { JoltDetector } from '../src/jolt.ts'
import { rng } from '../src/presets.ts'
import { hmmDirection, hmmStep } from '../src/research/hmm.ts'
import { kalmanDirection, kalmanStep } from '../src/research/kalman.ts'
import { denoise, robustPeaks } from '../src/research/signal.ts'

const gauss = (r) => Math.sqrt(-2 * Math.log(r() || 1e-12)) * Math.cos(2 * Math.PI * r())

// ------------------------------------------------------------------ direction
// 120 s ride at a constant speed with one U-turn at 60 s (2 s stop), 1 Hz fixes,
// Gaussian position noise with sd = accuracy, 5 % of fixes dropped.
function ride(seed, sd, kph) {
  const r = rng(seed)
  const v = kph / 3.6
  const out = []
  let m = 2000
  for (let t = 0; t <= 120; t++) {
    const dir = t < 60 ? 1 : t < 62 ? 0 : -1
    if (t > 0) m += dir * v
    if (r() < 0.05) continue
    out.push({ t: t * 1000, m: m + sd * gauss(r), accuracy: sd, truth: dir })
  }
  return out
}
function scoreDirection(sd, kph) {
  const tally = { shipped: { right: 0, wrong: 0, abstain: 0, latency: [] }, kalman: { right: 0, wrong: 0, abstain: 0, latency: [] }, hmm: { right: 0, wrong: 0, abstain: 0, latency: [] }, vetoed: { right: 0, wrong: 0, abstain: 0, latency: [] } }
  let n = 0
  for (let seed = 1; seed <= 200; seed++) {
    let track = []
    let k = null
    let h = null
    const first = { shipped: null, kalman: null, hmm: null, vetoed: null }
    for (const p of ride(seed, sd, kph)) {
      track = record(track, p)
      k = kalmanStep(k, p)
      h = hmmStep(h, p)
      const shipped = estimate(track, p.t).dir
      const kd = kalmanDirection(k)
      // Candidate: keep the shipped answer, but abstain when the Kalman filter confidently disagrees.
      const est = { shipped, kalman: kd, hmm: hmmDirection(h), vetoed: kd !== 0 && kd === -shipped ? 0 : shipped }
      // Score only while moving (truth ±1) and after the first 10 s of warm-up.
      if (p.truth === 0 || p.t < 10000) continue
      n++
      for (const [name, d] of Object.entries(est)) {
        if (d === 0) tally[name].abstain++
        else if (d === p.truth) tally[name].right++
        else tally[name].wrong++
        if (p.truth === -1 && d === -1 && first[name] === null) first[name] = p.t - 62000
      }
    }
    for (const name of Object.keys(first)) if (first[name] !== null) tally[name].latency.push(first[name] / 1000)
  }
  const pct = (x) => Math.round((1000 * x) / n) / 10
  const med = (xs) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : null)
  return Object.fromEntries(
    Object.entries(tally).map(([k, v]) => [k, { rightPct: pct(v.right), wrongPct: pct(v.wrong), abstainPct: pct(v.abstain), reversalDetectedRuns: v.latency.length, medianReversalLatencyS: med(v.latency) }]),
  )
}
const direction = []
for (const sd of [5, 10, 20]) for (const kph of [15, 40]) direction.push({ accuracyM: sd, kph, scoredFixes: 'moving fixes after 10 s, 200 rides', ...scoreDirection(sd, kph) })

// ------------------------------------------------------------------ bumps
// 50 Hz vertical acceleration (gravity on z), road noise sd, pothole impulses of 5-9 m/s².
function bumps(seed, noiseSd) {
  const r = rng(seed)
  const hz = 50
  const n = 60 * hz
  const xs = Array.from({ length: n }, () => noiseSd * gauss(r))
  const truth = []
  for (let at = 5 * hz; at < n - hz; at += Math.round((4 + 6 * r()) * hz)) {
    const amp = 5 + 4 * r()
    xs[at] += amp
    xs[at + 1] -= amp * 0.6
    truth.push(at)
  }
  return { xs, truth, hz }
}
function scoreBumps(noiseSd) {
  const res = { shipped: { tp: 0, fp: 0 }, robustMad: { tp: 0, fp: 0 }, waveletMad: { tp: 0, fp: 0 } }
  let total = 0
  for (let seed = 1; seed <= 100; seed++) {
    const { xs, truth, hz } = bumps(seed, noiseSd)
    total += truth.length
    const det = new JoltDetector()
    const shipped = []
    xs.forEach((v, i) => {
      const j = det.update(i * (1000 / hz), [0, 0, 9.81 + v], 30)
      if (j) shipped.push(i)
    })
    const runs = { shipped, robustMad: robustPeaks(xs), waveletMad: robustPeaks(denoise(xs.slice(0, 2048).concat(xs.slice(2048, 4096)).concat(xs.slice(4096)), 3)) }
    for (const [name, hits] of Object.entries(runs)) {
      const used = new Set()
      for (const h of hits) {
        const match = truth.find((t) => Math.abs(t - h) <= 3 && !used.has(t))
        if (match !== undefined) { used.add(match); res[name].tp++ } else res[name].fp++
      }
    }
  }
  return Object.fromEntries(Object.entries(res).map(([k, v]) => [k, { detected: v.tp, of: total, recallPct: Math.round((1000 * v.tp) / total) / 10, falsePerMinute: Math.round((100 * v.fp) / 100) / 100 }]))
}
const bumpResults = [0.3, 0.8, 1.5].map((sd) => ({ roadNoiseSd: sd, ...scoreBumps(sd) }))

const out = {
  metric: 'research-comparisons',
  provenance: 'Synthetic tracks and synthetic acceleration generated by code. Not recorded on a road or a phone.',
  command: 'node --experimental-strip-types scripts/research.mjs',
  direction,
  bumps: bumpResults,
  notes: [
    'Direction: shipped = src/approach.ts estimate(); kalman and hmm are src/research; vetoed = shipped, but abstain when the Kalman filter confidently says the opposite. Abstaining is safe; a wrong direction is not.',
    'Bumps: shipped = src/jolt.ts JoltDetector at 30 km/h; the research detectors see the same samples. The wavelet variant denoises before the MAD detector. Impulses are idealised.',
  ],
}
writeFileSync('docs/results/research.json', `${JSON.stringify(out, null, 1)}\n`)
for (const d of direction) console.log(`acc ${d.accuracyM} m ${d.kph} km/h`, JSON.stringify({ s: d.shipped, v: d.vetoed }))
for (const b of bumpResults) console.log('noise', b.roadNoiseSd, JSON.stringify({ s: b.shipped, r: b.robustMad, w: b.waveletMad }))

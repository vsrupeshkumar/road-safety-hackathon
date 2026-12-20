// Controlled placement experiments for spatial corroboration. These are
// constructed examples, not probabilities of failure on real roads.
import { corroborate, methods, type Method, type Observation, type Candidate } from '../cluster.ts'
import type { Kind } from '../engine.ts'

const T = 1_766_000_000_000
let serial = 0
const obs = (
  m: number,
  profile: string,
  kind: Kind = 'Pothole',
  extra: Partial<Observation> = {},
) => ({ id: `o${serial++}`, m, kind, profile, at: T, accuracy: 10, ...extra }) as Observation

type Truth = { name: string; ids: Set<string> }
export type Outcome = 'correct' | 'merged' | 'split' | 'unconfirmed'
function score(cands: Candidate[], truths: Truth[]) {
  const owner = new Map<string, string>()
  for (const t of truths) for (const id of t.ids) owner.set(id, t.name)
  const confirmed = cands.filter((c) => c.confirmed)
  const merged = confirmed.filter(
    (c) => new Set([...c.members, ...c.repeats].map((id) => owner.get(id))).size > 1,
  )
  return truths.map((t) => {
    const hits = confirmed.filter((c) => c.members.some((id) => t.ids.has(id)))
    if (hits.some((c) => merged.includes(c))) return 'merged' as Outcome
    if (hits.length === 1) return 'correct' as Outcome
    const parts = cands.filter((c) => [...c.members, ...c.repeats].some((id) => t.ids.has(id)))
    return (parts.length > 1 ? 'split' : 'unconfirmed') as Outcome
  })
}

/** Three profiles at centre−d, centre, centre+d. The centre sweeps 50 integer
 * offsets across one 50 m segment (1000–1049 m). One report per profile. */
export function boundarySweep(d: number, method: Method) {
  let confirmed = 0
  let maxError = 0
  for (let k = 0; k < 50; k++) {
    const c = 1000 + k
    const xs = [obs(c - d, 'a'), obs(c, 'b'), obs(c + d, 'c')]
    const hit = corroborate(xs, T, method).find((x) => x.confirmed)
    if (hit) {
      confirmed++
      maxError = Math.max(maxError, Math.abs(hit.centre - c))
    }
  }
  return { placements: 50, confirmed, maxCentreErrorM: maxError }
}

/** Two same-type hazards `gap` metres apart, three different profiles each with
 * reports at −3, 0 and +3 m. The pair sweeps 50 offsets. */
export function pairSweep(gap: number, method: Method) {
  const counts = { correct: 0, merged: 0, split: 0, unconfirmed: 0 }
  for (let k = 0; k < 50; k++) {
    const a = 1000 + k
    const b = a + gap
    const A = [obs(a - 3, 'a1'), obs(a, 'a2'), obs(a + 3, 'a3')]
    const B = [obs(b - 3, 'b1'), obs(b, 'b2'), obs(b + 3, 'b3')]
    const out = score(corroborate([...A, ...B], T, method), [
      { name: 'A', ids: new Set(A.map((x) => x.id)) },
      { name: 'B', ids: new Set(B.map((x) => x.id)) },
    ])
    for (const r of out) counts[r]++
  }
  return { hazards: 100, ...counts }
}

/** Fixed adverse cases. Each returns pass/fail against a written expectation. */
export function adverseCases(method: Method) {
  const cases: { name: string; expected: string; pass: boolean; detail: string }[] = []
  const add = (name: string, expected: string, pass: boolean, detail: string) =>
    cases.push({ name, expected, pass, detail })
  {
    // One profile, three reports and a forwarded duplicate: never confirms.
    const x = obs(2000, 'solo')
    const xs = [x, { ...x }, obs(2003, 'solo'), obs(1998, 'solo')]
    const c = corroborate(xs, T, method)
    add(
      'repeats-by-one-profile',
      'no confirmation',
      !c.some((k) => k.confirmed),
      `${c.length} candidates, support ${c.map((k) => k.support)}`,
    )
  }
  {
    // Different types at one point stay separate.
    const xs = ['p', 'q', 'r'].flatMap((p) => [
      obs(3000, p, 'Pothole'),
      obs(3000, p, 'Loose gravel'),
    ])
    const c = corroborate(xs, T, method).filter((k) => k.confirmed)
    add(
      'types-at-one-point',
      'two confirmed, one per type',
      c.length === 2 && new Set(c.map((k) => k.kind)).size === 2,
      `${c.length} confirmed`,
    )
  }
  {
    // Blind crossing seen from opposite approaches: kept apart when direction is known.
    const xs = [
      ...['n1', 'n2', 'n3'].map((p) => obs(4000, p, 'Blind crossing', { dir: 1 })),
      ...['s1', 's2', 's3'].map((p) => obs(4004, p, 'Blind crossing', { dir: -1 })),
    ]
    const c = corroborate(xs, T, method).filter((k) => k.confirmed)
    add(
      'opposite-approaches',
      'two directional candidates',
      c.length === 2 && c.every((k) => k.dir !== 0),
      `${c.length} confirmed, dirs ${c.map((k) => k.dir)}`,
    )
  }
  {
    // Asymmetric error: reports at 0, +12 and +24 m from a hazard at 1045 m.
    const xs = [obs(1045, 'x'), obs(1057, 'y'), obs(1069, 'z')]
    const c = corroborate(xs, T, method)
    add(
      'asymmetric-error',
      'one confirmed candidate',
      c.filter((k) => k.confirmed).length === 1,
      `${c.length} candidates`,
    )
  }
  {
    // A chain of single reports every 12 m must not join 1000 m and 1060 m.
    const xs = [1000, 1012, 1024, 1036, 1048, 1060].map((m, i) => obs(m, `c${i}`))
    const c = corroborate(xs, T, method).filter((k) => k.confirmed)
    const wide = c.some((k) => k.end - k.start > 40)
    add(
      'no-chaining',
      'no confirmed candidate wider than 40 m',
      !wide,
      `${c.length} confirmed, spans ${c.map((k) => k.end - k.start)}`,
    )
  }
  {
    // Arrival order must not change the result.
    const base = [1000, 1004, 1020, 1033, 1049, 1051, 1055, 1090].map((m, i) => obs(m, `r${i % 5}`))
    const ref = JSON.stringify(corroborate(base, T, method))
    let same = true
    for (let seed = 1; seed <= 20; seed++) {
      const shuffled = [...base].sort(
        (a, b) => ((a.m * 7919 + seed * 104729) % 97) - ((b.m * 7919 + seed * 104729) % 97),
      )
      if (JSON.stringify(corroborate(shuffled, T, method)) !== ref) same = false
    }
    add(
      'arrival-order-invariant',
      'identical output for 20 orders',
      same,
      same ? 'identical' : 'differs',
    )
  }
  {
    // Expired evidence: a report 15 min old at read time no longer counts.
    const xs = [
      obs(5000, 'e1', 'Pothole', { at: T - 15 * 60000 }),
      obs(5000, 'e2'),
      obs(5001, 'e3'),
    ]
    const c = corroborate(xs, T, method)
    add(
      'expiry-boundary',
      'exactly 15 min old is excluded',
      !c.some((k) => k.confirmed),
      `support ${c.map((k) => k.support)}`,
    )
  }
  return cases
}

// Deterministic generator so every run of the report gives the same numbers.
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r())

/** Location error drawn from a normal distribution with σ metres. Single hazards
 * and pairs `gap` apart, three profiles each, uniformly placed. */
export function noisySweep(
  method: Method,
  sigma: number,
  gap: number | null,
  seed: number,
  trials = 400,
) {
  const r = rng(seed)
  const counts = { correct: 0, merged: 0, split: 0, unconfirmed: 0 }
  for (let i = 0; i < trials; i++) {
    const a = 500 + r() * 5000
    const A = ['a1', 'a2', 'a3'].map((p) => obs(Math.round(a + sigma * gauss(r)), p))
    const truths = [{ name: 'A', ids: new Set(A.map((x) => x.id)) }]
    let all = A
    if (gap !== null) {
      const B = ['b1', 'b2', 'b3'].map((p) => obs(Math.round(a + gap + sigma * gauss(r)), p))
      truths.push({ name: 'B', ids: new Set(B.map((x) => x.id)) })
      all = [...A, ...B]
    }
    for (const o of score(corroborate(all, T, method), truths)) counts[o]++
  }
  return { hazards: trials * (gap === null ? 1 : 2), ...counts }
}

export function corroborationReport() {
  const offsets = [1, 5, 10, 20]
  const gaps = [15, 30, 60]
  return methods.map((method) => ({
    method,
    boundary: offsets.map((d) => ({ offsetM: d, ...boundarySweep(d, method) })),
    pairs: gaps.map((gap) => ({ gapM: gap, ...pairSweep(gap, method) })),
    adverse: adverseCases(method),
    noisy: [4, 8, 15].flatMap((sigma) =>
      [null, 30, 60].map((gap) => ({
        sigmaM: sigma,
        gapM: gap,
        seed: 20261220,
        ...noisySweep(method, sigma, gap, 20261220),
      })),
    ),
  }))
}

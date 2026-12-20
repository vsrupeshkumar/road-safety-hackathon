// Spatial corroboration: which observations describe the same hazard?
//
// Four methods share one interface so the replay, the evaluation script and the
// tests compare them on identical input. Only `fixed50` matches what the live
// protocol can do today, because a live vote carries a 50 m segment index and no
// finer position. The other methods need a finer along-route position and are a
// simulation study until a versioned, consented payload exists (see
// docs/Corroboration.md). Every method is deterministic and invariant to the order
// in which observations arrive.
import type { Kind } from './engine.ts'

export type Observation = {
  /** Stable observation id. A forwarded copy or a retry carries the same id. */
  id: string
  /** Along-route position, metres. */
  m: number
  kind: Kind
  /** Pseudonymous browser profile. Not a person. */
  profile: string
  /** Observation time, ms. */
  at: number
  /** Direction of travel when known: +1 toward Vani Vihar, −1 toward Baramunda. */
  dir?: -1 | 0 | 1
  /** Location uncertainty radius, metres. */
  accuracy?: number
}
export type Candidate = {
  key: string
  kind: Kind
  dir: -1 | 0 | 1
  /** Robust centre: weighted median of the supporting observations, metres. */
  centre: number
  start: number
  end: number
  /** Distinct profiles. Duplicates and repeats by one profile add nothing. */
  support: number
  confirmed: boolean
  /** Observation ids that support the candidate, one per profile. */
  members: string[]
  /** Further observations by an already-counted profile. Not support. */
  repeats: string[]
  lastAt: number
}
export type Method = 'fixed50' | 'shifted25' | 'bounded' | 'density'
export const methods: Method[] = ['fixed50', 'shifted25', 'bounded', 'density']
export type ClusterOptions = {
  quorum: number
  lifetimeMs: number
  /** Maximum distance between the first and last supporting observation, metres. */
  maxSpanM: number
  /** Neighbourhood radius for density clustering, metres. */
  epsM: number
  /** Kinds whose warning depends on the approach direction. */
  directional: Kind[]
}
export const clusterDefaults: ClusterOptions = {
  quorum: 3,
  lifetimeMs: 15 * 60 * 1000,
  // A pothole plus about ±20 m phone error on either side. Assumption, not measured.
  maxSpanM: 40,
  epsM: 15,
  directional: ['Blind crossing'],
}

const byPosition = (a: Observation, b: Observation) =>
  a.m - b.m || a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/** Remove repeated deliveries and observations outside the lifetime. */
export function eligible(observations: Observation[], now: number, lifetimeMs: number) {
  const seen = new Map<string, Observation>()
  for (const o of observations) {
    if (!Number.isFinite(o.m) || !Number.isSafeInteger(o.at)) continue
    if (o.at <= now - lifetimeMs || o.at > now) continue
    const prior = seen.get(o.id)
    // A forwarded copy is the same observation. Keep the first canonical form.
    if (!prior || byPosition(o, prior) < 0) seen.set(o.id, o)
  }
  return [...seen.values()].sort(byPosition)
}

function weightedMedian(items: Observation[]) {
  const sorted = [...items].sort(byPosition)
  const weights = sorted.map((o) => 1 / Math.max(5, o.accuracy ?? 10))
  const half = weights.reduce((a, b) => a + b, 0) / 2
  let total = 0
  for (let i = 0; i < sorted.length; i++) {
    total += weights[i]
    if (total >= half - 1e-12) return sorted[i].m
  }
  return sorted[sorted.length - 1].m
}

/** One supporting observation per profile: its latest eligible observation. */
function build(
  items: Observation[],
  kind: Kind,
  dir: -1 | 0 | 1,
  quorum: number,
  key: string,
): Candidate {
  const latest = new Map<string, Observation>()
  for (const o of items) {
    const p = latest.get(o.profile)
    if (!p || o.at > p.at || (o.at === p.at && o.id < p.id)) latest.set(o.profile, o)
  }
  const members = [...latest.values()].sort(byPosition)
  const ids = new Set(members.map((o) => o.id))
  return {
    key,
    kind,
    dir,
    centre: Math.round(weightedMedian(members) * 10) / 10,
    start: members[0].m,
    end: members[members.length - 1].m,
    support: members.length,
    confirmed: members.length >= quorum,
    members: members.map((o) => o.id),
    repeats: items
      .filter((o) => !ids.has(o.id))
      .map((o) => o.id)
      .sort(),
    lastAt: Math.max(...members.map((o) => o.at)),
  }
}

function partitions(observations: Observation[], directional: Kind[]) {
  const parts = new Map<string, Observation[]>()
  for (const o of observations) {
    const dir = directional.includes(o.kind) ? (o.dir ?? 0) : 0
    const id = `${o.kind}|${dir}`
    if (!parts.has(id)) parts.set(id, [])
    parts.get(id)?.push(o)
  }
  return [...parts.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([id, items]) => {
      const [kind, dir] = id.split('|')
      return { kind: kind as Kind, dir: Number(dir) as -1 | 0 | 1, items: items.sort(byPosition) }
    })
}

function fixedBins(items: Observation[], kind: Kind, dir: -1 | 0 | 1, o: ClusterOptions) {
  const bins = new Map<number, Observation[]>()
  for (const x of items) {
    const b = Math.floor(x.m / 50)
    if (!bins.has(b)) bins.set(b, [])
    bins.get(b)?.push(x)
  }
  return [...bins.entries()]
    .sort(([a], [b]) => a - b)
    .map(([b, xs]) => build(xs, kind, dir, o.quorum, `${kind}:${dir}:f${b}`))
}

// Two grids, offset by 25 m. A confirmed bin from either grid claims its
// observations first, largest support first. Deliberately naive: it is the
// comparator that can improve the single-hazard test while merging neighbours.
function shiftedGrid(items: Observation[], kind: Kind, dir: -1 | 0 | 1, o: ClusterOptions) {
  const bins: { key: string; start: number; xs: Observation[] }[] = []
  for (const shift of [0, 25]) {
    const grid = new Map<number, Observation[]>()
    for (const x of items) {
      const b = Math.floor((x.m + shift) / 50)
      if (!grid.has(b)) grid.set(b, [])
      grid.get(b)?.push(x)
    }
    for (const [b, xs] of grid)
      bins.push({ key: `${shift ? 's' : 'f'}${b}`, start: b * 50 - shift, xs })
  }
  const taken = new Set<string>()
  const result: Candidate[] = []
  const profiles = (xs: Observation[]) => new Set(xs.map((x) => x.profile)).size
  for (;;) {
    let best: (typeof bins)[number] | undefined
    let bestSupport = 0
    for (const bin of bins) {
      const free = bin.xs.filter((x) => !taken.has(x.id))
      const support = profiles(free)
      if (
        support >= o.quorum &&
        (support > bestSupport ||
          (support === bestSupport &&
            best &&
            (bin.start < best.start || (bin.start === best.start && bin.key < best.key))))
      ) {
        best = bin
        bestSupport = support
      }
    }
    if (!best) break
    const free = best.xs.filter((x) => !taken.has(x.id))
    for (const x of free) taken.add(x.id)
    result.push(build(free, kind, dir, o.quorum, `${kind}:${dir}:${best.key}`))
  }
  const rest = items.filter((x) => !taken.has(x.id))
  return [...result, ...fixedBins(rest, kind, dir, o).filter((c) => !c.confirmed)]
}

// Bounded span: repeatedly take the tightest window of unassigned observations
// that reaches the quorum of distinct profiles (no wider than maxSpan). Then
// absorb further observations only within absorbM of its robust centre. The core
// cannot chain two distant hazards through intermediate reports, and a tight
// neighbouring hazard keeps its own reports because tighter cores go first.
// Ties: narrower, then earlier, then more support. Leftovers form unconfirmed
// candidates the same way with no quorum.
function boundedSpan(items: Observation[], kind: Kind, dir: -1 | 0 | 1, o: ClusterOptions) {
  let free = [...items]
  const result: Candidate[] = []
  const absorbM = o.maxSpanM / 4
  for (const quorum of [o.quorum, 1]) {
    for (;;) {
      let best: { i: number; j: number; support: number; span: number } | undefined
      for (let i = 0; i < free.length; i++) {
        const seen = new Set<string>()
        for (let j = i; j < free.length && free[j].m - free[i].m <= o.maxSpanM; j++) {
          seen.add(free[j].profile)
          if (seen.size < quorum) continue
          const span = free[j].m - free[i].m
          const support = seen.size
          if (
            !best ||
            span < best.span - 1e-9 ||
            (Math.abs(span - best.span) <= 1e-9 && support > best.support)
          )
            best = { i, j, support, span }
          break
        }
      }
      if (!best) break
      const core = free.slice(best.i, best.j + 1)
      const centre = weightedMedian(core)
      const lo = Math.min(core[0].m, centre - absorbM)
      const hi = Math.max(core[core.length - 1].m, centre + absorbM)
      const chosen = free.filter(
        (x) =>
          x.m >= lo &&
          x.m <= hi &&
          Math.max(x.m, core[core.length - 1].m) - Math.min(x.m, core[0].m) <= o.maxSpanM,
      )
      result.push(build(chosen, kind, dir, o.quorum, `${kind}:${dir}:b${Math.round(chosen[0].m)}`))
      const used = new Set(chosen.map((x) => x.id))
      free = free.filter((x) => !used.has(x.id))
    }
  }
  return result.sort((a, b) => a.start - b.start)
}

// DBSCAN along the road: a core observation has at least `quorum` distinct
// profiles within eps. Clusters grow through core points, then any cluster wider
// than maxSpan is re-split with the bounded method, so a chain of reports cannot
// join two distant hazards.
function density(items: Observation[], kind: Kind, dir: -1 | 0 | 1, o: ClusterOptions) {
  const n = items.length
  const neighbours = items.map((x) =>
    items.map((y, j) => (Math.abs(x.m - y.m) <= o.epsM ? j : -1)).filter((j) => j >= 0),
  )
  const core = neighbours.map((ns) => new Set(ns.map((j) => items[j].profile)).size >= o.quorum)
  const label = new Array<number>(n).fill(-1)
  let next = 0
  for (let i = 0; i < n; i++) {
    if (label[i] !== -1 || !core[i]) continue
    const id = next++
    const queue = [i]
    label[i] = id
    while (queue.length) {
      const k = queue.shift() as number
      if (!core[k]) continue
      for (const j of neighbours[k]) {
        if (label[j] === -1) {
          label[j] = id
          queue.push(j)
        }
      }
    }
  }
  const result: Candidate[] = []
  for (let id = 0; id < next; id++) {
    const xs = items.filter((_, i) => label[i] === id)
    if (xs[xs.length - 1].m - xs[0].m <= o.maxSpanM)
      result.push(build(xs, kind, dir, o.quorum, `${kind}:${dir}:d${Math.round(xs[0].m)}`))
    else result.push(...boundedSpan(xs, kind, dir, o))
  }
  const noise = items.filter((_, i) => label[i] === -1)
  result.push(...boundedSpan(noise, kind, dir, o))
  return result.sort((a, b) => a.start - b.start)
}

const implementations = {
  fixed50: fixedBins,
  shifted25: shiftedGrid,
  bounded: boundedSpan,
  density,
}

export function corroborate(
  observations: Observation[],
  now: number,
  method: Method,
  options: Partial<ClusterOptions> = {},
): Candidate[] {
  const o = { ...clusterDefaults, ...options }
  const live = eligible(observations, now, o.lifetimeMs)
  const out: Candidate[] = []
  // The fixed 50 m baseline reproduces the live protocol, which has no direction.
  const directional = method === 'fixed50' ? [] : o.directional
  for (const { kind, dir, items } of partitions(live, directional))
    out.push(...implementations[method](items, kind, dir, o))
  return out.sort((a, b) => a.start - b.start || (a.key < b.key ? -1 : 1))
}

/** Earliest time at which a candidate containing `ids` became confirmed. Each
 * observation's arrival time is the moment it could first be counted. */
export function confirmationTime(
  observations: (Observation & { receivedAt: number })[],
  ids: string[],
  method: Method,
  options: Partial<ClusterOptions> = {},
) {
  const times = [...new Set(observations.map((o) => o.receivedAt))].sort((a, b) => a - b)
  const want = new Set(ids)
  for (const t of times) {
    const known = observations.filter((o) => o.receivedAt <= t)
    const hit = corroborate(known, t, method, options).find(
      (c) => c.confirmed && c.members.some((id) => want.has(id)),
    )
    if (hit) return t
  }
  return null
}

/** Live protocol, option 1: keep the coarse 50 m segments and flag a possible
 * split. Two adjacent segments of one kind, neither confirmed, whose counts reach
 * the quorum together, might be one hazard on a boundary. The server cannot tell
 * whether one profile reported both, so this is never shown as confirmed. */
export function boundarySplits<E extends { segment: number; kind: Kind; count: number }>(
  entries: E[],
  quorum = clusterDefaults.quorum,
) {
  const flagged: { kind: Kind; segments: [number, number]; reports: number }[] = []
  const sorted = [...entries].sort((a, b) => a.segment - b.segment || (a.kind < b.kind ? -1 : 1))
  for (const a of sorted) {
    const b = sorted.find((e) => e.kind === a.kind && e.segment === a.segment + 1)
    if (!b || a.count >= quorum || b.count >= quorum) continue
    if (a.count + b.count >= quorum)
      flagged.push({ kind: a.kind, segments: [a.segment, b.segment], reports: a.count + b.count })
  }
  return flagged
}

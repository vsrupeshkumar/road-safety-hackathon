// Counts, paired differences and gates for the Crossing Check experiment.
// Definitions: docs/Crossing-Protocol.md. Everything is counted before it is rounded.
import { rng } from '../presets.ts'
import type { Coverage, SurveyEntry } from './crossingWorld.ts'
import { trialSettings, type ArmKey, type Encounter, type FalseKind, type Gap, type TrialResult } from './crossingTrial.ts'

export const statsSettings = { resamples: 2000, bootstrapSeed: 11, siteBootstrapSeed: 12, falseMarginPer100: 0.5 } as const
const r2 = (x: number | null) => (x === null ? null : Math.round(x * 100) / 100)
/** Undefined ratios are null, never zero. */
export const per100 = (n: number, d: number) => (d ? r2((100 * n) / d) : null)
const sum = <T>(xs: readonly T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0)
function quantile(xs: number[], q: number) {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor(q * (s.length - 1))]
}

export type Comparison = { id: string; link: 'online' | 'offline'; coverage: Coverage; D: ArmKey; E: ArmKey; S: ArmKey; N: ArmKey }
export const comparisons: Comparison[] = [
  { id: 'connected-100', link: 'online', coverage: 100, D: 'D', E: 'E:100', S: 'S:100', N: 'N:100' },
  { id: 'connected-50', link: 'online', coverage: 50, D: 'D', E: 'E:50', S: 'S:50', N: 'N:50' },
  { id: 'disconnected-100', link: 'offline', coverage: 100, D: 'D2', E: 'E2:100', S: 'S2:100', N: 'N2:100' },
  { id: 'disconnected-50', link: 'offline', coverage: 50, D: 'D2', E: 'E2:50', S: 'S2:50', N: 'N2:50' },
]
const isBlind = (e: Encounter) => e.kind === 'Blind crossing'
const scored = (e: Encounter) => e.brakeAtMs !== null

export function timing(encounters: readonly Encounter[], arm: ArmKey) {
  const known = encounters.filter(scored)
  const count = (o: string) => known.filter((e) => e.outcome[arm] === o).length
  const leads = known
    .filter((e) => e.outcome[arm] === 'timely')
    .map((e) => (e.brakeAtMs as number) - (e.firstMs[arm] as number))
  return {
    eligible: known.length,
    timely: count('timely'), late: count('late'), missed: count('missed'),
    timingUnavailable: encounters.length - known.length,
    timelyPer100: per100(count('timely'), known.length),
    medianLeadS: r2(leads.length ? (quantile(leads, 0.5) as number) / 1000 : null),
    p10LeadS: r2(leads.length ? (quantile(leads, 0.1) as number) / 1000 : null),
    // Separate flags. They never change the outcome above.
    timelyAndStillShownAtBraking: known.filter((e) => e.outcome[arm] === 'timely' && e.shownAtBrake[arm]).length,
    abstained: known.filter((e) => e.abstained[arm]).length,
    impracticallyEarly: leads.filter((x) => x > trialSettings.earlyMs).length,
  }
}
export function burden(results: readonly TrialResult[], arm: ArmKey) {
  const all = results.flatMap((r) => r.traversals)
  const eligible = results.flatMap((r) => r.encounters).filter(scored).length
  const falseAlerts = all.flatMap((t) => t.judged[arm].falseAlerts)
  const kinds: FalseKind[] = ['wrong-direction', 'passed', 'stale-label', 'phantom', 'wrong-road', 'pre-onset']
  const negatives = all.filter((t) => t.negative)
  const alerts = sum(all, (t) => t.judged[arm].announcements)
  return {
    traversals: all.length,
    alerts,
    alertsPer100Traversals: per100(alerts, all.length),
    alertsWrongFromTheStart: sum(all, (t) => t.judged[arm].announcedWrong),
    traversalsWithoutBlindCrossing: negatives.length,
    alertsOnThose: sum(negatives, (t) => t.judged[arm].announcements),
    falseAlerts: falseAlerts.length,
    falsePer100Traversals: per100(falseAlerts.length, all.length),
    falsePer100Eligible: per100(falseAlerts.length, eligible),
    /** Split by who was wrong: the record on that day, or the phone reading a true record. */
    falseFromReviews: {
      recordWrong: falseAlerts.filter((f) => f.recordTrue === false).length,
      recordTrue: falseAlerts.filter((f) => f.recordTrue === true).length,
    },
    falseByKind: Object.fromEntries(kinds.map((k) => [k, falseAlerts.filter((f) => f.kind === k).length])),
    duplicated: sum(all, (t) => t.judged[arm].duplicated),
    ambiguousMatches: sum(all, (t) => t.judged[arm].ambiguous),
  }
}

// ------------------------------------------------------------------ paired differences
export type Interval = { estimate: number | null; low: number | null; high: number | null; numerator: number; denominator: number }
type Row = { x: number; n: number }
/** 100 * sum(x) / sum(n), resampling whole rows. Both arms sit in one row, so every
 * resample draws the same scenarios for both. */
function interval(rows: readonly Row[], seed: number): Interval & { rawLow: number; rawHigh: number } {
  const { resamples } = statsSettings
  const draw = rng(seed)
  const boots: number[] = []
  for (let i = 0; i < resamples; i++) {
    let x = 0
    let n = 0
    for (let j = 0; j < rows.length; j++) {
      const row = rows[Math.floor(draw() * rows.length)]
      x += row.x
      n += row.n
    }
    if (n) boots.push((100 * x) / n)
  }
  boots.sort((a, b) => a - b)
  const numerator = sum(rows, (r) => r.x)
  const denominator = sum(rows, (r) => r.n)
  const rawLow = boots[Math.floor(0.025 * boots.length)] ?? Number.NaN
  const rawHigh = boots[Math.min(boots.length - 1, Math.floor(0.975 * boots.length))] ?? Number.NaN
  const show = (v: number) => (Number.isFinite(v) ? r2(v) : null)
  return { estimate: denominator ? r2((100 * numerator) / denominator) : null, low: show(rawLow), high: show(rawHigh), numerator, denominator, rawLow, rawHigh }
}
const publish = ({ rawLow: _l, rawHigh: _h, ...x }: ReturnType<typeof interval>): Interval => x

const timelyRow = (es: readonly Encounter[], a: ArmKey, b: ArmKey): Row => ({
  x: sum(es, (e) => Number(e.outcome[a] === 'timely') - Number(e.outcome[b] === 'timely')),
  n: es.length,
})
export function compare(results: readonly TrialResult[], a: ArmKey, b: ArmKey) {
  const { bootstrapSeed, siteBootstrapSeed, falseMarginPer100 } = statsSettings
  const mine = (r: TrialResult, crossing: boolean) => r.encounters.filter((e) => scored(e) && isBlind(e) === crossing)
  const timelyBlind = interval(results.map((r) => timelyRow(mine(r, true), a, b)), bootstrapSeed)
  const timelyOther = interval(results.map((r) => timelyRow(mine(r, false), a, b)), bootstrapSeed)
  const falseAlerts = interval(
    results.map((r) => ({
      x: sum(r.traversals, (t) => t.judged[a].falseAlerts.length - t.judged[b].falseAlerts.length),
      n: r.traversals.length,
    })),
    bootstrapSeed,
  )
  // Sensitivity: the ten or so physical places are the units, not the scenarios.
  const places = new Map<string, Encounter[]>()
  for (const e of results.flatMap((r) => mine(r, true))) places.set(e.place, [...(places.get(e.place) ?? []), e])
  const ids = [...places.keys()].sort()
  const bySite = interval(ids.map((id) => timelyRow(places.get(id) as Encounter[], a, b)), siteBootstrapSeed)
  const lost = sum(results, (r) =>
    sum(mine(r, false), (e) => Number(e.outcome[b] === 'timely' && e.outcome[a] !== 'timely')))
  return {
    unit: { timely: 'percentage points of eligible encounters', falseAlerts: 'per 100 traversals' },
    timelyBlindCrossings: publish(timelyBlind),
    timelyBlindCrossingsBySite: { ...publish(bySite), sites: ids.length },
    falseAlerts: publish(falseAlerts),
    timelyOtherHazards: publish(timelyOther),
    timelyOtherHazardsLost: lost,
    conditions: {
      timelyLowerBoundAboveZero: timelyBlind.rawLow > 0,
      falseUpperBoundWithinMargin: falseAlerts.rawHigh <= falseMarginPer100,
      noOtherTimelyWarningLost: lost === 0,
    },
    supported: timelyBlind.rawLow > 0 && falseAlerts.rawHigh <= falseMarginPer100 && lost === 0,
  }
}

// ------------------------------------------------------------------ the whole report
export function summariseComparison(results: readonly TrialResult[], c: Comparison) {
  const all = results.flatMap((r) => r.encounters)
  const groups = {
    allEligible: all,
    blindCrossings: all.filter(isBlind),
    reviewedSites: all.filter((e) => isBlind(e) && e.reviewed[c.coverage]),
    unreviewedSites: all.filter((e) => isBlind(e) && !e.reviewed[c.coverage]),
    otherHazards: all.filter((e) => !isBlind(e)),
  }
  const names = ['D', 'E', 'S', 'N'] as const
  const label = (n: (typeof names)[number]) => (c.link === 'offline' ? `${n}2` : n)
  return {
    id: c.id, recipient: c.link === 'online' ? 'connected' : 'disconnected', assumedCoveragePercent: c.coverage,
    timing: Object.fromEntries(
      Object.entries(groups).map(([g, es]) => [g, Object.fromEntries(names.map((n) => [label(n), timing(es, c[n])]))]),
    ),
    alerts: Object.fromEntries(names.map((n) => [label(n), burden(results, c[n])])),
    [`${label('E')}-minus-${label('D')}`]: compare(results, c.E, c.D),
    [`${label('E')}-minus-${label('S')}`]: compare(results, c.E, c.S),
    [`${label('E')}-minus-${label('N')}`]: compare(results, c.E, c.N),
  }
}

/** Why blind crossings had no usable record, and what E made of each group. */
export function gapTable(results: readonly TrialResult[], arm: ArmKey) {
  const all = results.flatMap((r) => r.encounters).filter((e) => isBlind(e) && scored(e))
  const gaps: Gap[] = ['covered', 'omitted', 'draft', 'not-installed', 'expired', 'withdrawn', 'wrong-direction', 'gross-offset', 'temporary']
  return gaps.map((gap) => {
    const es = all.filter((e) => e.gap === gap)
    return { gap, eligible: es.length, timely: es.filter((e) => e.outcome[arm] === 'timely').length }
  })
}
/** Which record caused which false alerts, for the arm that uses all records. */
export function recordTable(results: readonly TrialResult[], survey: readonly SurveyEntry[], arms: readonly ArmKey[]) {
  const all = results.flatMap((r) => r.traversals)
  return survey.flatMap((e) => {
    const id = e.record?.siteId
    if (!id) return []
    return [{
      siteId: id, crossing: e.crossing, surveyError: e.record?.state === 'draft' ? 'draft' : e.error,
      falseAlerts: Object.fromEntries(arms.map((a) => [a, sum(all, (t) => t.judged[a].falseAlerts.filter((f) => f.siteId === id).length)])),
    }]
  })
}

export type Example = { reason: string; seen: number; seed: number; index: number; rider: number; what: string }
/** The first case of each kind of failure in seed order. Nothing is picked by hand. */
export function failures(results: readonly TrialResult[]): Example[] {
  const E: ArmKey = 'E:100'
  const S: ArmKey = 'S:100'
  const out = new Map<string, Example>()
  const note = (reason: string, r: TrialResult, rider: number, what: string) => {
    const x = out.get(reason)
    if (x) x.seen++
    else out.set(reason, { reason, seen: 1, seed: r.seed, index: r.index, rider, what })
  }
  for (const r of results) {
    for (const e of r.encounters) {
      if (!isBlind(e) || !scored(e) || e.outcome[E] === 'timely') continue
      const what = `${e.hazard} in direction ${e.dir}: ${e.outcome[E]}`
      note(`E not timely, record ${e.gap}`, r, e.rider, what)
      if (e.outcome[S] === 'timely') note('E not timely, S timely', r, e.rider, what)
    }
    for (const t of r.traversals) {
      for (const f of t.judged[E].falseAlerts)
        if (f.siteId) note(`E false alert from a review: ${f.kind}`, r, t.rider, `${f.siteId} at ${f.at} ms`)
      for (const f of t.judged[E].falseAlerts)
        if (f.recordTrue && f.kind === 'wrong-direction') note('E false alert from a true record: travel direction misread', r, t.rider, `${f.siteId} at ${f.at} ms`)
      if (t.judged[E].repeats) note('E alerted twice for one matched approach', r, t.rider, 'gate 1')
      if (t.judged[E].duplicated) note('E alerted twice about one real place', r, t.rider, 'group and review not matched, or key changed')
    }
  }
  return [...out.values()].sort((a, b) => (a.reason < b.reason ? -1 : 1))
}

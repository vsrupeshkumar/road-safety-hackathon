// Reviewer side of Crossing Check. This module knows the hidden truth (where the
// crossing really is, how the rider really moves, when reports will arrive). It turns a
// case into the observations one handset would have, feeds them to decideCrossing() and
// scores the answers afterwards. The policy never imports this file.
//
// Scenario times are ms from scenario start and map to UTC by a fixed epoch stored in
// the case, so replaying the same file on another day gives the same result.
import {
  corridorId, decideCrossing, initialState, policyVersion, type CommunitySpot, type CrossingDecision,
  type CrossingInput, type SiteReview,
} from '../crossing.ts'
import {
  deliveries, pollMs, riderEnd, serverState, stopDistance, traceHasReading, trueM,
  type Delivery, type ReportPlan, type RiderPlan, type Scenario, type TruthHazard,
} from '../effectiveness.ts'
import { lengthM } from '../route.ts'
import { liveSettings } from '../settings.ts'
import { presets } from '../presets.ts'
import siteFixture from '../data/crossing-sites.json' with { type: 'json' }

export const caseSchema = 'roadrelay.crossing-case/1' as const
/** 21 December 2026, 07:00 in Bhubaneswar. A label for the fixtures, not a real morning. */
export const scenarioEpochMs = Date.UTC(2026, 11, 21, 1, 30)
export const demoSites = siteFixture.sites as SiteReview[]

export type CaseInputs = {
  /** Time the recipient's phone loses data. From then on it makes no polls and keeps only
   * the snapshot of its last poll before that moment. null: connected throughout. */
  recipientOfflineFromMs: number | null
  road: CrossingInput['road']
  corridorId: string
  /** Review records installed on the phone, with UTC instants. */
  sites: SiteReview[]
  /** Added to the handset clock from atMs on. For clock-change tests only. */
  clockShift: { atMs: number; byMs: number } | null
  reports: ReportPlan[]
  rider: RiderPlan
}
export type CrossingCase = {
  schema: typeof caseSchema
  id: string
  title: string
  provenance: string
  epochMs: number
  inputs: CaseInputs
  /** Used only to place reports and to score. Never passed to the policy. */
  truth: { hazards: TruthHazard[] }
  expected?: CaseExpectation
}

export type Frame = {
  atMs: number
  /** The last scheduled poll at or before this decision, and the next one. */
  previousPollMs: number
  nextPollMs: number
  /** The poll whose answer the phone holds. Earlier than previousPollMs when offline. */
  snapshotPollMs: number | null
  online: boolean
  fix: { m: number; accuracy: number } | null
  communityCount: number
  confirmed: boolean
  decision: CrossingDecision
}
export type Outcome = 'timely' | 'late' | 'missed' | 'unavailable'
export type Score = {
  firstAheadMs: number | null
  arriveAtMs: number | null
  brakeAtMs: number | null
  marginMs: number | null
  outcome: Outcome
}
export type Replay = {
  caseId: string
  frames: Frame[]
  deliveries: Delivery[]
  serverQuorumMs: number | null
  clientQuorumMs: number | null
  community: Score
  site: Score
  /** First correct “ahead” advisory from either source. */
  any: Score
  peakCommunityCount: number
}

const wholeGroupFresh = (oldest: number, t: number) => oldest > t - liveSettings.voteLifetimeMs
/** What the relay client keeps from one poll. While online the snapshot is replaced every
 * five seconds, as in the locked experiment. Offline it ages by the rule in src/relay.ts:
 * the whole group is dropped when its oldest vote reaches 15 minutes. */
function held(ds: Delivery[], pollAt: number, t: number, online: boolean): CommunitySpot[] {
  return serverState(ds, pollAt)
    .filter((g) => online || wholeGroupFresh(g.oldest, t))
    .map((g) => ({
      m: Math.min(lengthM, g.segment * 50 + 25),
      key: `${g.segment}-${g.kind}`,
      count: g.count,
      kind: g.kind,
      confirmed: g.count >= liveSettings.quorum,
      last: g.latest,
    }))
}
export const previousPoll = (rider: RiderPlan, t: number) =>
  Math.floor((t - rider.pollPhaseMs) / pollMs) * pollMs + rider.pollPhaseMs

/** The braking point modelled for a constant positive speed. null means unavailable. */
export function brakingReference(rider: RiderPlan, crossingM: number) {
  let arriveAtMs: number | null = null
  const start = trueM(rider, rider.startAt)
  if ((crossingM - start) * rider.dir > 0)
    for (let t = rider.startAt; t <= riderEnd(rider); t += 100)
      if ((crossingM - trueM(rider, t)) * rider.dir <= 0) {
        arriveAtMs = t
        break
      }
  // A recorded trace has a varying speed, so the constant-speed formula does not apply.
  const constant = !rider.trace && Number.isFinite(rider.kph) && rider.kph >= 1
  const brakeAtMs =
    arriveAtMs === null || !constant
      ? null
      : arriveAtMs - (stopDistance(rider.kph, rider.wet) / (rider.kph / 3.6)) * 1000
  return { arriveAtMs, brakeAtMs }
}

const scenarioOf = (c: CrossingCase): Scenario => ({
  id: c.id, title: c.title, story: '', provenance: c.provenance,
  hazards: c.truth.hazards, reports: c.inputs.reports, riders: [c.inputs.rider],
})

export function score(first: number | null, ref: { arriveAtMs: number | null; brakeAtMs: number | null }): Score {
  const { arriveAtMs, brakeAtMs } = ref
  const valid = first !== null && (arriveAtMs === null || first < arriveAtMs)
  return {
    firstAheadMs: first, arriveAtMs, brakeAtMs,
    marginMs: first !== null && brakeAtMs !== null ? brakeAtMs - first : null,
    outcome: brakeAtMs === null ? 'unavailable' : !valid ? 'missed' : (first as number) <= brakeAtMs ? 'timely' : 'late',
  }
}

export type ReplayOptions = { /** false replays the community policy alone (arm D or D2). */ useSites?: boolean }
export function replay(c: CrossingCase, options: ReplayOptions = {}): Replay {
  const { rider, sites, recipientOfflineFromMs: cut, road, clockShift } = c.inputs
  const ds = deliveries(scenarioOf(c), true)
  const crossing = c.truth.hazards.find((h) => h.kind === 'Blind crossing')
  const ref = crossing ? brakingReference(rider, crossing.m) : { arriveAtMs: null, brakeAtMs: null }
  let state = initialState()
  const frames: Frame[] = []
  const firsts: { community: number | null; site: number | null } = { community: null, site: null }
  let clientQuorumMs: number | null = null
  const near = (m: number) => !!crossing && Math.abs(crossing.m - m) <= 50
  for (let t = rider.startAt; t <= riderEnd(rider); t += 1000) {
    const m = trueM(rider, t)
    if (m < 0 || m > lengthM) break
    const online = cut === null || t < cut
    const previousPollMs = previousPoll(rider, t)
    // The last poll strictly before the cut is the only snapshot an offline phone has.
    const lastBeforeCut = cut === null ? Infinity : previousPoll(rider, cut - 1)
    const snapshotPollMs = Math.min(previousPollMs, lastBeforeCut)
    const community = held(ds, snapshotPollMs, t, online)
    const k = Math.round((t - rider.startAt) / 1000)
    const outage = rider.outages.some(([a, b]) => t >= a && t < b)
    const shift = clockShift && t >= clockShift.atMs ? clockShift.byMs : 0
    const nowMs = c.epochMs + t + shift
    const fix =
      !outage && traceHasReading(rider, t)
        ? {
            t: nowMs,
            m: m + (rider.noiseM[k % rider.noiseM.length] ?? 0),
            accuracy: rider.accuracy,
            speed: rider.speedKnown ? rider.kph / 3.6 : null,
          }
        : null
    const { decision, next } = decideCrossing(
      { nowMs, fix, road, corridorId: c.inputs.corridorId, community, sites: options.useSites === false ? [] : sites },
      state,
    )
    state = next
    const group = community.filter((s) => s.kind === 'Blind crossing').sort((a, b) => b.count - a.count)[0]
    if (group?.confirmed && clientQuorumMs === null) clientQuorumMs = t
    // Correct means: a real crossing is still ahead and the claim points at it.
    const real = !!crossing && crossing.onset <= t && (crossing.m - m) * rider.dir > 0
    if (real && decision.community.state === 'ahead' && decision.community.kind === 'Blind crossing' && near(decision.community.m))
      firsts.community ??= t
    if (real && decision.site.state === 'ahead') {
      const id = decision.site.siteId
      const site = sites.find((s) => s.siteId === id) as SiteReview
      if (crossing.m >= site.fromM - 50 && crossing.m <= site.toM + 50) firsts.site ??= t
    }
    frames.push({
      atMs: t, previousPollMs, nextPollMs: previousPollMs + pollMs, snapshotPollMs, online,
      fix: fix && { m: fix.m, accuracy: fix.accuracy },
      communityCount: group?.count ?? 0, confirmed: group?.confirmed ?? false, decision,
    })
  }
  const receipts = [...new Set(ds.map((d) => d.receivedAt))].sort((a, b) => a - b)
  const first = [firsts.community, firsts.site].filter((x) => x !== null).sort((a, b) => a - b)[0] ?? null
  return {
    caseId: c.id, frames, deliveries: ds,
    serverQuorumMs: receipts.find((t) => serverState(ds, t).some((g) => g.kind === 'Blind crossing' && g.count >= liveSettings.quorum)) ?? null,
    clientQuorumMs,
    community: score(firsts.community, ref),
    site: score(firsts.site, ref),
    any: score(first, ref),
    peakCommunityCount: Math.max(0, ...frames.map((f) => f.communityCount)),
  }
}

// ------------------------------------------------------------------ ready-made cases
const p13 = () => structuredClone(presets.find((p) => p.id === 'p13-pedestrian-crossing') as Scenario)
export type CaseOptions = {
  /** How many of the three reports exist. */
  reports?: 0 | 1 | 2 | 3
  thirdUploadMs?: number
  pollPhaseMs?: number
  sites?: SiteReview[]
  recipientOfflineFromMs?: number | null
  /** The same speed, noise and distance, mirrored to come from the other side. */
  reverse?: boolean
  outages?: [number, number][]
  accuracy?: number
  road?: CrossingInput['road']
  /** Moves the whole morning, for instance to pass the expiry of a review. */
  epochMs?: number
}
/** p13 with only the named inputs changed. The preset itself is never modified. */
export function crossingCase(id: string, title: string, o: CaseOptions = {}): CrossingCase {
  const s = p13()
  const rider = { ...s.riders[0], pollPhaseMs: o.pollPhaseMs ?? s.riders[0].pollPhaseMs }
  if (o.outages) rider.outages = o.outages
  if (o.accuracy !== undefined) rider.accuracy = o.accuracy
  if (o.reverse) {
    const at = s.hazards[0].m
    rider.startM = at + (at - rider.startM)
    rider.dir = -1
    rider.noiseM = rider.noiseM.map((x) => -x)
  }
  const reports = s.reports.slice(0, o.reports ?? 3)
  if (o.thirdUploadMs !== undefined && reports[2]) reports[2] = { ...reports[2], uploadMs: o.thirdUploadMs }
  return {
    schema: caseSchema, id, title, provenance: s.provenance,
    epochMs: o.epochMs ?? scenarioEpochMs,
    inputs: {
      recipientOfflineFromMs: o.recipientOfflineFromMs ?? null,
      road: o.road ?? 'matched', corridorId, sites: o.sites ?? [], clockShift: null, reports, rider,
    },
    truth: { hazards: s.hazards },
  }
}

// ------------------------------------------------------------------ the poll edge
export type PollEdge = { pollMs: number; onTime: { uploadMs: number; replay: Replay }; oneMsLater: { uploadMs: number; replay: Replay } }
/** Evaluates both sides of every client poll the third report could still catch. No
 * monotone search is assumed: each edge is run, and only those whose outcome changes
 * are returned. */
export function pollEdges(base: CrossingCase, index = 2): PollEdge[] {
  const report = base.inputs.reports[index]
  const rider = base.inputs.rider
  const crossing = base.truth.hazards.find((h) => h.kind === 'Blind crossing')
  if (!report || !crossing) return []
  const ref = brakingReference(rider, crossing.m)
  // When the report would arrive with no upload delay. Later for a phone that was offline.
  const instant = { ...scenarioOf(base), reports: [{ ...report, uploadMs: 0 }] }
  const earliestMs = deliveries(instant, true)[0]?.receivedAt
  if (ref.brakeAtMs === null || earliestMs === undefined) return []
  const at = (uploadMs: number) => {
    const c = structuredClone(base)
    c.inputs.reports[index].uploadMs = uploadMs
    return { uploadMs, replay: replay(c, { useSites: false }) }
  }
  const edges: PollEdge[] = []
  for (let poll = previousPoll(rider, rider.startAt); poll <= ref.brakeAtMs + pollMs; poll += pollMs) {
    const uploadMs = poll - earliestMs
    if (uploadMs < 0) continue
    const onTime = at(uploadMs)
    const oneMsLater = at(uploadMs + 1)
    if (onTime.replay.community.outcome !== oneMsLater.replay.community.outcome) edges.push({ pollMs: poll, onTime, oneMsLater })
  }
  return edges
}

// ------------------------------------------------------------------ evidence files
/** One line per change in what the phone would conclude. */
export type Step = {
  atMs: number
  community: string
  communityCount: number
  site: string
  siteId: string | null
  evidence: string
  text: string | null
  source: string | null
  /** Alerts that begin on this decision. */
  alert: string
  /** Distance of each advisory when the step begins, metres. A new value starts no step. */
  gapM: number[]
}
export type CaseExpectation = {
  policy: string
  steps: Step[]
  serverQuorumMs: number | null
  clientQuorumMs: number | null
  communityFirstAheadMs: number | null
  siteFirstAheadMs: number | null
  brakeAtMs: number | null
  marginMs: number | null
  outcome: Outcome
}
const stepOf = (f: Frame): Step => ({
  atMs: f.atMs,
  community: f.decision.community.reason,
  communityCount: f.communityCount,
  site: f.decision.site.reason,
  siteId: ('siteId' in f.decision.site && f.decision.site.siteId) || null,
  evidence: f.decision.advisories.map((a) => a.evidence.join('+')).join(', '),
  text: f.decision.advisories.map((a) => a.text).join(' ') || null,
  source: f.decision.advisories.map((a) => a.source).join(', ') || null,
  alert: f.decision.announce.join(', '),
  gapM: f.decision.advisories.map((a) => Math.round(a.gapM * 10) / 10),
})
const stepFields = ['community', 'communityCount', 'site', 'siteId', 'evidence', 'text', 'source', 'alert'] as const satisfies (keyof Step)[]
export function steps(frames: Frame[]): Step[] {
  const out: Step[] = []
  for (const s of frames.map(stepOf)) {
    const last = out.at(-1)
    if (!last || stepFields.some((k) => last[k] !== s[k])) out.push(s)
  }
  return out
}
export function expectation(r: Replay): CaseExpectation {
  return {
    policy: policyVersion,
    steps: steps(r.frames),
    serverQuorumMs: r.serverQuorumMs,
    clientQuorumMs: r.clientQuorumMs,
    communityFirstAheadMs: r.community.firstAheadMs,
    siteFirstAheadMs: r.site.firstAheadMs,
    brakeAtMs: r.any.brakeAtMs,
    marginMs: r.any.marginMs,
    outcome: r.any.outcome,
  }
}
export type Difference = { atMs: number | null; field: string; expected: unknown; actual: unknown }
/** The earliest decision that differs, then the summary fields. */
export function firstDifference(expected: CaseExpectation, actual: CaseExpectation): Difference | null {
  if (expected.policy !== actual.policy) return { atMs: null, field: 'policy', expected: expected.policy, actual: actual.policy }
  const n = Math.max(expected.steps.length, actual.steps.length)
  for (let i = 0; i < n; i++) {
    const e = expected.steps[i]
    const a = actual.steps[i]
    if (!e || !a) return { atMs: (e ?? a).atMs, field: 'steps', expected: e ?? null, actual: a ?? null }
    if (e.atMs !== a.atMs) return { atMs: Math.min(e.atMs, a.atMs), field: 'atMs', expected: e.atMs, actual: a.atMs }
    for (const k of stepFields) if (e[k] !== a[k]) return { atMs: a.atMs, field: k, expected: e[k], actual: a[k] }
    if (JSON.stringify(e.gapM) !== JSON.stringify(a.gapM)) return { atMs: a.atMs, field: 'gapM', expected: e.gapM, actual: a.gapM }
  }
  const extra = Object.keys(expected.steps[0] ?? {}).find((k) => k !== 'atMs' && k !== 'gapM' && !(stepFields as readonly string[]).includes(k))
  if (extra) return { atMs: expected.steps[0].atMs, field: extra, expected: 'unknown field', actual: null }
  for (const k of ['serverQuorumMs', 'clientQuorumMs', 'communityFirstAheadMs', 'siteFirstAheadMs', 'brakeAtMs', 'marginMs', 'outcome'] as const)
    if (expected[k] !== actual[k]) return { atMs: null, field: k, expected: expected[k], actual: actual[k] }
  return null
}

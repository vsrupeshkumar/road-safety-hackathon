// RoadRelay Crossing Check: the one decision function shared by the lab, the CLI and
// the example consumer. Pure and synchronous: no storage, network, DOM, Date.now() or
// randomness. It may only see what the handset has at that moment. Hidden truth, future
// reports and scoring deadlines belong to src/evaluate/crossing.ts and never come in here.
//
// Two sources, two lifetimes, never mixed:
//   community      three distinct profiles, 15 min votes (unchanged production policy)
//   reviewed-site  a time-limited human review of an interval of road, zero votes
import { estimate, fresh, horizon, prioritize, record, type Direction, type Reading } from './approach.ts'
import type { Kind } from './engine.ts'
import { lengthM } from './route.ts'

export const siteSchema = 'roadrelay.site/1' as const
export const policyVersion = 'crossing-policy/1'
export const corridorId = 'nh16-bhubaneswar'
/** Changes whenever the mapped centreline or its zero point changes. */
export const geometryVersion = `nh16-centreline/1:${lengthM}`

export type SiteReview = {
  schema: typeof siteSchema
  siteId: string
  corridorId: string
  geometryVersion: string
  revision: number
  /** +1 is Baramunda toward Vani Vihar. A review covers one approach direction only. */
  direction: 1 | -1
  fromM: number
  toM: number
  reason: 'obstructed-view' | 'limited-sight-distance'
  source: 'synthetic-review'
  state: 'draft' | 'reviewed' | 'withdrawn'
  reviewedAtMs: number
  expiresAtMs: number
}

export const reviewLimits = {
  /** A crossing record describes a crossing, not a stretch of road. */
  minLengthM: 1,
  maxLengthM: 200,
  /** A review cannot outlive this without a new human look. Pilot assumption. */
  maxValidityMs: 180 * 24 * 60 * 60 * 1000,
  maxRevision: 1_000_000,
  maxSites: 500,
} as const

const fields = [
  'schema', 'siteId', 'corridorId', 'geometryVersion', 'revision', 'direction', 'fromM', 'toM',
  'reason', 'source', 'state', 'reviewedAtMs', 'expiresAtMs',
]
const instant = (x: unknown): x is number =>
  Number.isSafeInteger(x) && (x as number) > 0 && (x as number) <= 8640000000000000

/** Structural validation used on every way in: form, file import, storage and CLI. */
export function reviewErrors(input: unknown): string[] {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return ['not-an-object']
  const r = input as Record<string, unknown>
  const errors: string[] = []
  if (Object.keys(r).some((k) => !fields.includes(k))) errors.push('unknown-field')
  if (r.schema !== siteSchema) errors.push('schema')
  if (typeof r.siteId !== 'string' || !/^[a-z0-9][a-z0-9-]{2,63}$/.test(r.siteId)) errors.push('siteId')
  if (r.corridorId !== corridorId) errors.push('corridorId')
  if (r.geometryVersion !== geometryVersion) errors.push('geometryVersion')
  if (!Number.isSafeInteger(r.revision) || (r.revision as number) < 1 || (r.revision as number) > reviewLimits.maxRevision)
    errors.push('revision')
  if (r.direction !== 1 && r.direction !== -1) errors.push('direction')
  const from = r.fromM
  const to = r.toM
  if (typeof from !== 'number' || typeof to !== 'number' || !Number.isFinite(from) || !Number.isFinite(to))
    errors.push('interval')
  else if (from < 0 || to > lengthM || to - from < reviewLimits.minLengthM || to - from > reviewLimits.maxLengthM)
    errors.push('interval')
  if (r.reason !== 'obstructed-view' && r.reason !== 'limited-sight-distance') errors.push('reason')
  if (r.source !== 'synthetic-review') errors.push('source')
  if (r.state !== 'draft' && r.state !== 'reviewed' && r.state !== 'withdrawn') errors.push('state')
  if (!instant(r.reviewedAtMs)) errors.push('reviewedAtMs')
  if (!instant(r.expiresAtMs)) errors.push('expiresAtMs')
  if (instant(r.reviewedAtMs) && instant(r.expiresAtMs)) {
    if (r.expiresAtMs <= r.reviewedAtMs) errors.push('expiry-before-review')
    else if (r.expiresAtMs - r.reviewedAtMs > reviewLimits.maxValidityMs) errors.push('validity-too-long')
  }
  return errors
}
export const isReview = (input: unknown): input is SiteReview => reviewErrors(input).length === 0

export type ReviewStatus = 'valid' | 'invalid' | 'draft' | 'withdrawn' | 'future' | 'expired'
/** Valid only while reviewedAtMs <= now < expiresAtMs. Exactly at expiry it is expired. */
export function reviewStatus(r: SiteReview, nowMs: number): ReviewStatus {
  if (!Number.isFinite(nowMs) || !isReview(r)) return 'invalid'
  if (r.state !== 'reviewed') return r.state
  if (nowMs < r.reviewedAtMs) return 'future'
  return nowMs < r.expiresAtMs ? 'valid' : 'expired'
}

// ------------------------------------------------------------------ decision
export type CommunitySpot = { key: string; kind: Kind; m: number; count: number; confirmed: boolean; last: number }
export type CrossingInput = {
  /** The handset clock, UTC milliseconds. */
  nowMs: number
  /** A new GPS fix projected on the corridor, or null when none arrived. fix.t is UTC ms. */
  fix: Reading | null
  /** From the map matcher. 'ambiguous' when a parallel road cannot be ruled out. */
  road: 'matched' | 'ambiguous' | 'off-road'
  corridorId: string
  /** The group spots this handset currently holds, already aged by the relay client. */
  community: readonly CommunitySpot[]
  /** The records installed on this handset, whatever their state. */
  sites: readonly SiteReview[]
}

export type SiteReason =
  | 'site-ahead' // ahead
  | 'site-close' // nearby: the interval overlaps the location uncertainty
  | 'direction-uncertain' // nearby: close enough, but no credible direction
  | 'no-site'
  | 'beyond-horizon'
  | 'opposite-direction'
  | 'passed'
  | 'review-draft'
  | 'review-expired'
  | 'review-withdrawn'
  | 'review-future'
  | 'review-invalid'
  | 'gps-missing'
  | 'gps-stale'
  | 'gps-coarse'
  | 'road-ambiguous'
  | 'off-road'
  | 'wrong-corridor'
  | 'clock-rollback'
export type SiteDecision =
  | { state: 'suppressed'; reason: Exclude<SiteReason, 'site-ahead' | 'site-close' | 'direction-uncertain'>; siteId?: string }
  | { state: 'nearby'; reason: 'site-close' | 'direction-uncertain'; siteId: string; gapM: number }
  | { state: 'ahead'; reason: 'site-ahead'; siteId: string; gapM: number; expiresAtMs: number }
export type CommunityDecision =
  | { state: 'suppressed'; reason: 'no-confirmed-group' | 'gps-unusable' | 'none-ahead' }
  | { state: 'nearby' | 'ahead'; reason: 'confirmed-nearby' | 'confirmed-ahead'; key: string; kind: Kind; m: number; gapM: number; count: number }
export type Evidence = 'community' | 'reviewed-site'
export type Advisory = {
  kind: Kind
  text: string
  evidence: Evidence[]
  source: string
  /** Distance to the nearest edge of the interval or segment, metres. */
  gapM: number
  siteId?: string
  spotKey?: string
}
export type CrossingDecision = {
  policy: typeof policyVersion
  community: CommunityDecision
  site: SiteDecision
  /** What the handset may show, highest priority first. Empty means nothing is claimed,
   * which is never the same as "the road is clear". */
  advisories: Advisory[]
  /** Advisory texts that begin on this decision. Each approach announces a site once. */
  announce: Evidence[]
  direction: Direction
}
/** One approach to one site. endedAtMs is null while the approach is still running. */
type Episode = { siteId: string; startedAtMs: number; endedAtMs: number | null }
export type CrossingState = Readonly<{
  track: readonly Reading[]
  /** Highest clock value seen. An expired review must not revive when a clock goes back. */
  highWaterMs: number
  lastFix: Reading | null
  episodes: readonly Episode[]
  communityKey: string | null
}>
export const initialState = (highWaterMs = 0): CrossingState => ({
  track: [], highWaterMs, lastFix: null, episodes: [], communityKey: null,
})

export const crossingSettings = {
  /** Same horizon as the live group warning, so the comparison is like for like. */
  horizonM: horizon,
  /** Same limit as record(): a fix worse than this supports nothing. */
  maxAccuracyM: 50,
  /** A site may be announced again only after this long and after its approach ended. */
  rearmMs: 60_000,
  /** Clock jitter below this is not a rollback. */
  rollbackToleranceMs: 1000,
  segmentHalfM: 25,
} as const

export const siteText = 'Blind crossing ahead. View may be blocked.'
export const siteSource = 'Offline site review · simulation'
const communityText = (kind: Kind) => (kind === 'Blind crossing' ? siteText : `${kind} ahead.`)
export const votes = (count: number) => `${count} rider ${count === 1 ? 'report' : 'reports'}`

/** Signed distances along the travel direction to the near and far ends of an interval. */
export function interval(site: Pick<SiteReview, 'fromM' | 'toM'>, m: number, dir: 1 | -1) {
  const a = dir * (site.fromM - m)
  const b = dir * (site.toM - m)
  return { near: Math.min(a, b), far: Math.max(a, b) }
}

type Candidate = { decision: SiteDecision; rank: number; gap: number; siteId: string }
// Most useful explanation first. Only 'ahead' and 'nearby' ever reach the rider view.
const rank: Record<string, number> = {
  'site-ahead': 0, 'site-close': 1, 'direction-uncertain': 2, 'opposite-direction': 3,
  'review-expired': 4, 'review-withdrawn': 5, 'review-future': 6, 'review-draft': 7, 'review-invalid': 8,
  passed: 9, 'beyond-horizon': 10,
}

function considerSite(site: SiteReview, m: number, accuracy: number, dir: Direction, nowMs: number): Candidate {
  const status = reviewStatus(site, nowMs)
  const out = (decision: SiteDecision, gap: number) =>
    ({ decision, gap, siteId: site.siteId, rank: rank[decision.reason] })
  // Distance regardless of direction, to decide whether the record is relevant at all.
  const span = m < site.fromM ? site.fromM - m : m > site.toM ? m - site.toM : 0
  const siteId = site.siteId
  if (status === 'invalid') return out({ state: 'suppressed', reason: 'review-invalid', siteId }, Infinity)
  if (span > crossingSettings.horizonM) return out({ state: 'suppressed', reason: 'beyond-horizon', siteId }, span)
  if (status !== 'valid') return out({ state: 'suppressed', reason: `review-${status}`, siteId }, span)
  if (!dir) return out({ state: 'nearby', reason: 'direction-uncertain', siteId, gapM: span }, span)
  if (dir !== site.direction) return out({ state: 'suppressed', reason: 'opposite-direction', siteId }, span)
  // The interval already carries the extent of the crossing, so only the reported
  // accuracy widens it. Adding a 25 m half-segment here would count the extent twice.
  const { near, far } = interval(site, m, dir)
  if (far < -accuracy) return out({ state: 'suppressed', reason: 'passed', siteId }, span)
  if (near <= accuracy) return out({ state: 'nearby', reason: 'site-close', siteId, gapM: Math.max(0, near) }, span)
  return out({ state: 'ahead', reason: 'site-ahead', siteId, gapM: near, expiresAtMs: site.expiresAtMs }, near)
}

function decideSite(input: CrossingInput, state: CrossingState, track: Reading[], rolledBack: boolean) {
  const end = track.at(-1)
  const none = (reason: Extract<SiteDecision, { state: 'suppressed' }>['reason']) =>
    ({ best: { state: 'suppressed', reason } as SiteDecision, all: [] as Candidate[] })
  if (!input.sites.length) return none('no-site')
  if (rolledBack) return none('clock-rollback')
  if (input.corridorId !== corridorId) return none('wrong-corridor')
  if (input.road !== 'matched') return none(input.road === 'ambiguous' ? 'road-ambiguous' : 'off-road')
  const seen = input.fix ?? state.lastFix
  if (!seen) return none('gps-missing')
  if (!(seen.accuracy >= 0 && seen.accuracy <= crossingSettings.maxAccuracyM)) return none('gps-coarse')
  if (!fresh(end, input.nowMs)) return none('gps-stale')
  const { dir, m } = estimate(track, input.nowMs)
  const all = input.sites
    .map((s) => considerSite(s, m, (end as Reading).accuracy, dir, input.nowMs))
    .sort((a, b) => a.rank - b.rank || a.gap - b.gap || (a.siteId < b.siteId ? -1 : 1))
  return { best: all[0].decision, all }
}

function decideCommunity(input: CrossingInput, track: Reading[]): CommunityDecision {
  if (!input.community.some((s) => s.confirmed)) return { state: 'suppressed', reason: 'no-confirmed-group' }
  if (!track.length || !fresh(track.at(-1), input.nowMs)) return { state: 'suppressed', reason: 'gps-unusable' }
  // Exactly the production call. Nothing about a site review reaches it.
  const p = prioritize([...input.community], track, input.nowMs)
  const spot = p.ahead ?? p.nearby
  if (!spot) return { state: 'suppressed', reason: 'none-ahead' }
  return {
    state: p.ahead ? 'ahead' : 'nearby',
    reason: p.ahead ? 'confirmed-ahead' : 'confirmed-nearby',
    key: spot.key, kind: spot.kind, m: spot.m, count: spot.count,
    gapM: Math.max(0, Math.abs(spot.m - p.m) - crossingSettings.segmentHalfM),
  }
}

/** One 50 m group segment and one reviewed interval describe the same crossing only when
 * they overlap and no other reviewed interval ahead overlaps that segment too. */
function sameCrossing(c: CommunityDecision, s: SiteDecision, all: Candidate[], sites: readonly SiteReview[]) {
  if (c.state !== 'ahead' || s.state !== 'ahead' || c.kind !== 'Blind crossing') return false
  const half = crossingSettings.segmentHalfM
  const hits = all.filter((x) => {
    const site = sites.find((r) => r.siteId === x.siteId)
    return x.decision.state === 'ahead' && site && site.fromM < c.m + half && site.toM > c.m - half
  })
  return hits.length === 1 && hits[0].siteId === s.siteId
}

export function decideCrossing(input: CrossingInput, previous: CrossingState): { decision: CrossingDecision; next: CrossingState } {
  const rolledBack = input.nowMs < previous.highWaterMs - crossingSettings.rollbackToleranceMs
  const track = input.fix ? record([...previous.track], input.fix) : [...previous.track]
  const community = decideCommunity(input, track)
  const { best: site, all } = decideSite(input, previous, track, rolledBack)
  const direction = estimate(track, input.nowMs).dir

  const advisories: Advisory[] = []
  const merged = sameCrossing(community, site, all, input.sites)
  // A confirmed community warning always keeps its place. A review is never allowed to
  // push a different hazard off the screen; it is added below it.
  if (community.state === 'ahead')
    advisories.push({
      kind: community.kind,
      text: communityText(community.kind),
      evidence: merged ? ['community', 'reviewed-site'] : ['community'],
      source: merged ? `${votes(community.count)} · ${siteSource}` : votes(community.count),
      gapM: community.gapM,
      spotKey: community.key,
      ...(merged && site.state === 'ahead' ? { siteId: site.siteId } : {}),
    })
  if (site.state === 'ahead' && !merged)
    advisories.push({
      kind: 'Blind crossing', text: siteText, evidence: ['reviewed-site'], source: siteSource,
      gapM: site.gapM, siteId: site.siteId,
    })

  // One announcement per approach. An approach ends when the site is behind the rider,
  // out of the horizon, or the rider has credibly turned round.
  const announce: Evidence[] = []
  let episodes = previous.episodes.map((e) => {
    const now = all.find((x) => x.siteId === e.siteId)?.decision
    const ended = !!now && ['passed', 'beyond-horizon', 'opposite-direction'].includes(now.reason)
    return ended && e.endedAtMs === null ? { ...e, endedAtMs: input.nowMs } : e
  })
  if (site.state === 'ahead') {
    const known = episodes.find((e) => e.siteId === site.siteId)
    const rearmed = known?.endedAtMs != null && input.nowMs - known.endedAtMs >= crossingSettings.rearmMs
    if (!known || rearmed) {
      episodes = [
        ...episodes.filter((e) => e.siteId !== site.siteId),
        { siteId: site.siteId, startedAtMs: input.nowMs, endedAtMs: null },
      ]
      // Already on screen from the group for the same crossing: extra provenance, no new alert.
      if (!(merged && community.state === 'ahead' && previous.communityKey === community.key))
        announce.push('reviewed-site')
    } else if (known.endedAtMs !== null) {
      // Noise at the horizon or at the crossing itself. The same approach goes on, silently.
      episodes = episodes.map((e) => (e === known ? { ...e, endedAtMs: null } : e))
    }
  }
  const communityKey = community.state === 'ahead' ? community.key : null
  if (communityKey && communityKey !== previous.communityKey) {
    // The same crossing was already announced from its review: one approach, one alert.
    const already = merged && site.state === 'ahead' && previous.episodes.some((e) => e.siteId === site.siteId && e.endedAtMs === null)
    if (!already) announce.unshift('community')
  }
  return {
    decision: {
      policy: policyVersion, community, site, advisories,
      announce: merged && announce.length === 2 ? ['community'] : announce,
      direction,
    },
    next: {
      track,
      highWaterMs: Math.max(previous.highWaterMs, input.nowMs),
      lastFix: input.fix ?? previous.lastFix,
      episodes,
      // Keep the last key across a brief gap, so noise does not repeat an alert.
      communityKey: communityKey ?? (input.community.some((s) => s.key === previous.communityKey && s.confirmed) ? previous.communityKey : null),
    },
  }
}

/** Plain-language reason for reviewer and parked views. Never says the road is clear. */
export const reasonText: Record<SiteReason, string> = {
  'site-ahead': 'A valid review covers a crossing ahead in this direction.',
  'site-close': 'The crossing is within the GPS uncertainty, so “ahead” cannot be claimed.',
  'direction-uncertain': 'Direction uncertain. A reviewed crossing is near, but not claimed as ahead.',
  'no-site': 'No review is installed on this phone.',
  'beyond-horizon': 'The reviewed crossing is more than 500 m away.',
  'opposite-direction': 'The review covers the other approach direction.',
  passed: 'The reviewed crossing is behind the rider.',
  'review-draft': 'The record is a draft. Drafts never warn anyone.',
  'review-expired': 'Review expired. It can no longer contribute.',
  'review-withdrawn': 'The review was withdrawn on this phone.',
  'review-future': 'The review starts later than this phone’s clock.',
  'review-invalid': 'The record failed validation.',
  'gps-missing': 'No GPS position yet.',
  'gps-stale': 'GPS position is stale. Direction cannot be claimed.',
  'gps-coarse': 'GPS accuracy is worse than 50 m.',
  'road-ambiguous': 'A parallel road cannot be ruled out.',
  'off-road': 'The phone is not on the mapped road.',
  'wrong-corridor': 'The review belongs to another corridor.',
  'clock-rollback': 'The phone clock went backwards. Reviews are paused.',
}

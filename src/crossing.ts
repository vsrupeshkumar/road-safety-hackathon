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
export const policyVersion = 'crossing-policy/2'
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
/** One approach to one site or group segment. endedAtMs is null while it is still running.
 * seenAtMs is the last time the phone could tell where it was relative to it. */
export type Episode = {
  id: string
  startedAtMs: number
  seenAtMs: number
  endedAtMs: number | null
  /** Groups only: the segment centre, kept so an approach can end after the group is gone. */
  m?: number
  /** Groups only: whether the group reports a blind crossing. */
  crossing?: boolean
  /** Groups only: the one reviewed site that shares its alert with this group. */
  siteId?: string
}
export type CrossingState = Readonly<{
  track: readonly Reading[]
  /** Highest clock value seen. An expired review must not revive when a clock goes back. */
  highWaterMs: number
  lastFix: Reading | null
  episodes: readonly Episode[]
  /** The same for confirmed groups. */
  groups: readonly Episode[]
  /** The travel direction the reviews rely on, and one that may replace it. */
  heading: Heading
}>
export type Heading = Readonly<{ dir: Direction; candidate: Direction; fixes: number }>
export const initialState = (highWaterMs = 0): CrossingState => ({
  track: [], highWaterMs, lastFix: null, episodes: [], groups: [],
  heading: { dir: 0, candidate: 0, fixes: 0 },
})

export const crossingSettings = {
  /** Same horizon as the live group warning, so the comparison is like for like. */
  horizonM: horizon,
  /** Same limit as record(): a fix worse than this supports nothing. */
  maxAccuracyM: 50,
  /** A site may be announced again only after this long and after its approach ended. */
  rearmMs: 60_000,
  /** Leaving the horizon ends an approach only this far outside it, so a queue or GPS noise
   * at 500 m does not start a second one. The same as the worst accepted accuracy. */
  leaveM: 50,
  /** With no usable position near a site for this long, the old approach is over. */
  forgetMs: 10 * 60_000,
  /** A group segment and one reviewed interval this close share a single alert. Each keeps
   * its own line, because the positions alone cannot prove they are the same crossing. */
  adjacentM: 25,
  /** Clock jitter below this is not a rollback. */
  rollbackToleranceMs: 1000,
  segmentHalfM: 25,
  /** A new travel direction counts for a review only after this many fixes in a row agree.
   * One noisy estimate must not turn a record for the other side into an alert. */
  steadyFixes: 3,
  /** A fix stamped further ahead of the phone's clock than this is ignored. */
  futureFixMs: 3000,
} as const

/** One direction estimate per fix. The known direction stays until another one has been seen
 * steadyFixes times in a row. An estimate of 0 supports no direction and restarts the count. */
function steady(h: Heading, seen: Direction): Heading {
  if (!seen || seen === h.dir) return { dir: h.dir, candidate: 0, fixes: 0 }
  const fixes = seen === h.candidate ? h.fixes + 1 : 1
  return fixes >= crossingSettings.steadyFixes ? { dir: seen, candidate: 0, fixes: 0 } : { dir: h.dir, candidate: seen, fixes }
}

/** The newest revision of each site. A caller may pass two versions of one record, and an
 * old one must not speak for a withdrawn one. At equal revisions the withdrawal counts. */
function newest(sites: readonly SiteReview[]) {
  const best = new Map<unknown, SiteReview>()
  for (const s of sites) {
    const held = best.get(s?.siteId)
    // Validated only here, when an id appears twice. A damaged copy never hides a good one.
    if (!held || !isReview(held) || (isReview(s) && (s.revision > held.revision || (s.revision === held.revision && s.state === 'withdrawn'))))
      best.set(s?.siteId, s)
  }
  return best.size === sites.length ? sites : [...best.values()]
}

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

/** sinceFixM is how far the rider may have gone since the last fix. During a gap it can only
 * take "ahead" away. It never claims that the site has been passed. */
function considerSite(site: SiteReview, m: number, accuracy: number, dir: Direction, sinceFixM: number, nowMs: number, highWaterMs: number): Candidate {
  const now = reviewStatus(site, nowMs)
  // Any clock step back, however small, must not revive a review that was seen to expire.
  const status = now === 'valid' && highWaterMs >= site.expiresAtMs ? 'expired' : now
  const out = (decision: SiteDecision, gap: number) =>
    ({ decision, gap, siteId: site?.siteId, rank: rank[decision.reason] })
  if (status === 'invalid') return out({ state: 'suppressed', reason: 'review-invalid', siteId: site?.siteId }, Infinity)
  // Distance regardless of direction, to decide whether the record is relevant at all.
  const span = m < site.fromM ? site.fromM - m : m > site.toM ? m - site.toM : 0
  const siteId = site.siteId
  if (span > crossingSettings.horizonM) return out({ state: 'suppressed', reason: 'beyond-horizon', siteId }, span)
  if (status !== 'valid') return out({ state: 'suppressed', reason: `review-${status}`, siteId }, span)
  if (!dir) return out({ state: 'nearby', reason: 'direction-uncertain', siteId, gapM: span }, span)
  if (dir !== site.direction) return out({ state: 'suppressed', reason: 'opposite-direction', siteId }, span)
  // The interval already carries the extent of the crossing, so only the reported
  // accuracy widens it. Adding a 25 m half-segment here would count the extent twice.
  const { near, far } = interval(site, m, dir)
  if (far < -accuracy) return out({ state: 'suppressed', reason: 'passed', siteId }, span)
  const left = near - sinceFixM
  if (left <= accuracy) return out({ state: 'nearby', reason: 'site-close', siteId, gapM: Math.max(0, left) }, span)
  return out({ state: 'ahead', reason: 'site-ahead', siteId, gapM: left, expiresAtMs: site.expiresAtMs }, near)
}

function decideSite(input: CrossingInput, state: CrossingState, track: Reading[], rolledBack: boolean, dir: Direction) {
  const end = track.at(-1)
  const none = (reason: Extract<SiteDecision, { state: 'suppressed' }>['reason']) =>
    ({ best: { state: 'suppressed', reason } as SiteDecision, all: [] as Candidate[] })
  if (!input.sites.length) return none('no-site')
  if (rolledBack) return none('clock-rollback')
  if (input.corridorId !== corridorId) return none('wrong-corridor')
  if (input.road !== 'matched') return none(input.road === 'ambiguous' ? 'road-ambiguous' : 'off-road')
  const seen = input.fix ?? state.lastFix
  if (!seen) return none('gps-missing')
  if (!input.fix && !fresh(seen, input.nowMs)) return none('gps-stale')
  if (!(seen.accuracy >= 0 && seen.accuracy <= crossingSettings.maxAccuracyM)) return none('gps-coarse')
  if (!fresh(end, input.nowMs)) return none('gps-stale')
  const { m } = estimate(track, input.nowMs)
  const { accuracy, speed, t } = end as Reading
  const sinceFixM = (Math.max(0, speed ?? 0) * Math.max(0, input.nowMs - t)) / 1000
  const all = input.sites
    .map((s) => considerSite(s, m, accuracy, dir, sinceFixM, input.nowMs, state.highWaterMs))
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

/** Whether a reviewed interval lies in a 50 m group segment, or within some metres of it. */
function touches(sites: readonly SiteReview[], siteId: string, segmentM: number, within = 0) {
  const site = sites.find((r) => r?.siteId === siteId)
  const reach = crossingSettings.segmentHalfM + within
  return !!site && site.fromM < segmentM + reach && site.toM > segmentM - reach
}
/** One group segment and one reviewed interval describe the same crossing only when they
 * overlap and no other reviewed interval near or ahead overlaps that segment too. */
function sameCrossing(c: CommunityDecision, s: SiteDecision, all: Candidate[], sites: readonly SiteReview[]) {
  if (c.state !== 'ahead' || s.state !== 'ahead' || c.kind !== 'Blind crossing') return false
  const hits = all.filter((x) => x.decision.state !== 'suppressed' && touches(sites, x.siteId, c.m))
  return hits.length === 1 && hits[0].siteId === s.siteId
}

/** Brings the approaches up to date and says whether a new one begins with ahead.
 * over tells if an approach has ended, or undefined when the phone cannot tell now. An
 * approach that ended starts again only when the phone is sure of its direction. */
function follow(
  previous: readonly Episode[], over: (e: Episode) => boolean | undefined,
  ahead: Pick<Episode, 'id' | 'm' | 'crossing'> | null, nowMs: number, sure = true,
): { episodes: Episode[]; begins: boolean } {
  // A broken clock says nothing about time, so it must not end or forget an approach.
  if (!Number.isFinite(nowMs)) return { episodes: [...previous], begins: false }
  const episodes = previous
    .filter((e) => nowMs - e.seenAtMs < crossingSettings.forgetMs)
    .map((e) => {
      const ended = over(e)
      if (ended === undefined) return e
      return { ...e, seenAtMs: nowMs, endedAtMs: ended ? (e.endedAtMs ?? nowMs) : e.endedAtMs }
    })
  if (!ahead) return { episodes, begins: false }
  const known = episodes.find((e) => e.id === ahead.id)
  const others = episodes.filter((e) => e !== known)
  // Ahead again soon after an end is noise at the horizon or a quick turn. It stays silent.
  if (known?.endedAtMs != null && !sure) return { episodes, begins: false }
  if (known && (known.endedAtMs === null || nowMs - known.endedAtMs < crossingSettings.rearmMs))
    return { episodes: [...others, { ...known, endedAtMs: null }], begins: false }
  return { episodes: [...others, { ...ahead, startedAtMs: nowMs, seenAtMs: nowMs, endedAtMs: null }], begins: true }
}

export function decideCrossing(given: CrossingInput, previous: CrossingState): { decision: CrossingDecision; next: CrossingState } {
  // One fix stamped in the future would block every later one, so it is left out.
  const early = !!given.fix && given.fix.t - given.nowMs > crossingSettings.futureFixMs
  const input: CrossingInput = { ...given, sites: newest(given.sites), fix: early ? null : given.fix }
  // A clock that is not a number cannot support a review either.
  const rolledBack = !(input.nowMs >= previous.highWaterMs - crossingSettings.rollbackToleranceMs)
  // Copied, so a caller that reuses one fix object cannot change the history.
  const fix = input.fix && { ...input.fix }
  const track = fix ? record([...previous.track], fix) : [...previous.track]
  const community = decideCommunity(input, track)
  const { dir: direction, m } = estimate(track, input.nowMs)
  const heading = fix ? steady(previous.heading, direction) : previous.heading
  // Reviews and the end of an approach need a direction that was seen several times.
  const sure = direction === heading.dir ? direction : 0
  const { best: site, all } = decideSite(input, previous, track, rolledBack, sure)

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
  // well outside the horizon, or the rider has credibly turned round.
  const end = track.at(-1)
  const outside = crossingSettings.horizonM + crossingSettings.leaveM
  const forSite = follow(previous.episodes, (e) => {
    const now = all.find((x) => x.siteId === e.id)
    if (!now || now.decision.reason.startsWith('review-')) return undefined
    if (now.decision.reason === 'beyond-horizon') return now.gap > outside
    return now.decision.reason === 'passed' || now.decision.reason === 'opposite-direction'
  }, site.state === 'ahead' ? { id: site.siteId } : null, input.nowMs)
  const forGroup = follow(previous.groups, (e) => {
    if (!end || !fresh(end, input.nowMs)) return undefined
    const gap = (e.m as number) - m
    return Math.abs(gap) > outside || (sure !== 0 && gap * sure < -(crossingSettings.segmentHalfM + end.accuracy))
  }, community.state === 'ahead' ? { id: community.key, m: community.m, crossing: community.kind === 'Blind crossing' } : null, input.nowMs, sure !== 0)
  // Both sources say the same words about a crossing. Whichever came first has said them,
  // even if it is only nearby by now. One group alert can stand for one reviewed site.
  let groups = forGroup.episodes
  const share = (group: Episode, siteId: string) => {
    groups = groups.map((e) => (e === group ? { ...e, siteId } : e))
  }
  const near = (siteId: string, group: Episode) =>
    !!group.crossing && touches(input.sites, siteId, group.m as number, crossingSettings.adjacentM)
  /** An alert from before the last pass does not stand for a new approach. */
  const stands = (alert: Episode, earlier: Episode | undefined) =>
    alert.endedAtMs === null && !((earlier?.endedAtMs ?? -Infinity) > alert.startedAtMs)
  const announce: Evidence[] = []
  if (forGroup.begins) {
    const group = groups.at(-1) as Episode
    const before = previous.groups.find((e) => e.id === group.id)
    // A site alert that would begin on this same decision has not been given yet.
    const given = forSite.begins ? forSite.episodes.slice(0, -1) : forSite.episodes
    const told = given.find((e) => stands(e, before) && near(e.id, group))
    if (told) share(group, told.id)
    else announce.push('community')
  }
  if (forSite.begins && site.state === 'ahead') {
    const before = previous.episodes.find((e) => e.id === site.siteId)
    const told = groups.find((e) => stands(e, before) && near(site.siteId, e) && (e.siteId ?? site.siteId) === site.siteId)
    if (told) share(told, site.siteId)
    else announce.push('reviewed-site')
  }
  return {
    decision: {
      policy: policyVersion, community, site, advisories,
      announce,
      direction,
    },
    next: {
      track,
      highWaterMs: Number.isFinite(input.nowMs) ? Math.max(previous.highWaterMs, input.nowMs) : previous.highWaterMs,
      lastFix: fix ?? previous.lastFix,
      episodes: forSite.episodes,
      groups,
      heading,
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

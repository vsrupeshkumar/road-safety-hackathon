// One paired trial of the Crossing Check experiment (docs/Crossing-Protocol.md).
//
//   observe()  hidden truth -> what one phone could know, tick by tick
//   decide()   the policies. They see an Observation and nothing else
//   judge()    scores the displayed claims against the hidden truth afterwards
//
// Arms on the same observations:
//   D  community policy alone          E  D plus the installed reviews, decideCrossing()
//   S  D plus a static alert: nearest valid record within 300 m, no direction logic
//   N  S with one plain direction check, hidden once the place is reached
// D2, E2, S2, N2 are the same policies on a phone that lost its data connection at the cut.
import { fresh, prioritize, record, type Reading } from '../approach.ts'
import {
  corridorId, crossingSettings, decideCrossing, initialState,
  type CommunityDecision, type CommunitySpot, type CrossingDecision, type CrossingInput, type SiteReview,
} from '../crossing.ts'
import {
  deliveries, riderEnd, serverState, traceHasReading, trueM, type Delivery, type RiderPlan, type Scenario,
} from '../effectiveness.ts'
import type { Kind } from '../engine.ts'
import { lengthM } from '../route.ts'
import { liveSettings } from '../settings.ts'
import { brakingReference, previousPoll, score, type Outcome } from './crossing.ts'
import {
  installed, type Coverage, type CrossingScenario, type Inventory, type Journey, type SurveyEntry,
} from './crossingWorld.ts'

export const trialVersion = 'crossing-trial/2'
export const trialSettings = {
  /** The simple baseline, same radius as condition B of the locked experiment. */
  staticRadiusM: 300,
  /** A claim may miss the true place by this much. Same tolerance as the locked experiment. */
  toleranceM: 50,
  /** An encounter is scored only if the whole 500 m horizon before it was ridden. */
  minApproachM: crossingSettings.horizonM,
  /** Timely, but this long before the modelled braking point is called impractically early. */
  earlyMs: 45_000,
} as const

// ------------------------------------------------------------------ observation
export type Tick = {
  nowMs: number
  fix: Reading | null
  road: CrossingInput['road']
  online: readonly CommunitySpot[]
  /** The same phone without data since the cut: the last snapshot, ageing. */
  offline: readonly CommunitySpot[]
}
export type Observation = { corridorId: string; ticks: Tick[] }

const spots = (ds: Delivery[], pollAt: number) => {
  const groups = serverState(ds, pollAt)
  return groups.map((g) => ({
    oldest: g.oldest,
    spot: {
      m: Math.min(lengthM, g.segment * 50 + 25), key: `${g.segment}-${g.kind}`, count: g.count, kind: g.kind,
      confirmed: g.count >= liveSettings.quorum, last: g.latest,
    } satisfies CommunitySpot,
  }))
}
/** The rider's own ticks, one per second, until the ride or the corridor ends. */
export function tickTimes(rider: RiderPlan) {
  const out: number[] = []
  for (let t = rider.startAt; t <= riderEnd(rider); t += 1000) {
    const m = trueM(rider, t)
    if (m < 0 || m > lengthM) break
    out.push(t)
  }
  return out
}
export function observe(
  s: Pick<CrossingScenario, 'epochMs' | 'scenario'>, ds: Delivery[],
  j: Pick<Journey, 'rider' | 'ambiguityDetected' | 'cutMs'>, parallel: Inventory['parallel'] | null,
): Observation {
  const { rider, cutMs } = j
  const polled = new Map<number, ReturnType<typeof spots>>()
  const at = (poll: number) => {
    let x = polled.get(poll)
    if (!x) {
      x = spots(ds, poll)
      polled.set(poll, x)
    }
    return x
  }
  const lastBeforeCut = previousPoll(rider, cutMs - 1)
  // The map matcher sees the last measured position, never the true one.
  let measured = Number.NaN
  const ticks = tickTimes(rider).map((t): Tick => {
    const m = trueM(rider, t)
    const k = Math.round((t - rider.startAt) / 1000)
    const poll = previousPoll(rider, t)
    const now = at(poll)
    const seen = !rider.outages.some(([a, b]) => t >= a && t < b) && traceHasReading(rider, t)
    const online = now.map((x) => x.spot)
    const noisy = m + (rider.noiseM[k % rider.noiseM.length] ?? 0)
    if (seen) measured = noisy
    return {
      nowMs: s.epochMs + t,
      fix: seen
        ? {
            t: s.epochMs + t, m: noisy, accuracy: rider.accuracy,
            speed: rider.speedKnown ? rider.kph / 3.6 : null,
          }
        : null,
      road: parallel && j.ambiguityDetected && measured >= parallel.fromM && measured <= parallel.toM ? 'ambiguous' : 'matched',
      online,
      // src/relay.ts drops a whole group when its oldest vote reaches 15 minutes.
      offline:
        t < cutMs
          ? online
          : at(Math.min(poll, lastBeforeCut)).filter((x) => x.oldest > t - liveSettings.voteLifetimeMs).map((x) => x.spot),
    }
  })
  return { corridorId, ticks }
}

// ------------------------------------------------------------------ policies
export type Arm = 'D' | 'E' | 'S' | 'N'
export type Link = 'online' | 'offline'
/** One thing the phone displays. A merged advisory has two keys and counts once. */
export type Claim = { keys: string[]; kind: Kind; parts: { lo: number; hi: number }[]; siteId?: string }
export type Shown = {
  claims: Claim[]
  /** Keys of the claims that start with an alert on this tick. */
  announced: string[]
  community: CommunityDecision
  site: CrossingDecision['site']
}
function shownOf(d: CrossingDecision, sites: readonly SiteReview[]): Shown {
  const claims = d.advisories.map((a): Claim => {
    const site = a.siteId ? sites.find((x) => x.siteId === a.siteId) : undefined
    const c = d.community
    return {
      keys: [a.spotKey, a.siteId].filter((x) => x !== undefined),
      kind: a.kind,
      parts: [
        ...(a.spotKey && c.state === 'ahead' ? [{ lo: c.m, hi: c.m }] : []),
        ...(site ? [{ lo: site.fromM, hi: site.toM }] : []),
      ],
      ...(a.siteId ? { siteId: a.siteId } : {}),
    }
  })
  const announced = d.announce.flatMap((e) =>
    e === 'community' ? (d.community.state === 'ahead' ? [d.community.key] : []) : d.site.state === 'ahead' ? [d.site.siteId] : [],
  )
  return { claims, announced, community: d.community, site: d.site }
}

/** Our own reading of the record rules, so that the leak count does not trust the policy. */
export const usable = (r: SiteReview, nowMs: number) =>
  r.state === 'reviewed' && r.corridorId === corridorId && nowMs >= r.reviewedAtMs && nowMs < r.expiresAtMs
const span = (r: SiteReview, m: number) => (m < r.fromM ? r.fromM - m : m > r.toM ? m - r.toM : 0)

const run = (o: Observation, link: Link, sites: readonly SiteReview[]): Shown[] => {
  let state = initialState()
  return o.ticks.map((tick) => {
    const { decision, next } = decideCrossing(
      { nowMs: tick.nowMs, fix: tick.fix, road: tick.road, corridorId: o.corridorId, community: tick[link], sites },
      state,
    )
    state = next
    return shownOf(decision, sites)
  })
}
/** The baselines. S: no map matching, direction or uncertainty. N adds one direction check:
 * the last fix against a fix at least 5 s older, and the place must still be in front.
 * Both alert once per record. */
function addStatic(o: Observation, community: readonly Shown[], sites: readonly SiteReview[], directional = false): Shown[] {
  let last: Reading | null = null
  let fixes: Reading[] = []
  const alerted = new Set<string>()
  return o.ticks.map((tick, i) => {
    last = tick.fix ?? last
    const here = last
    const shown = community[i]
    if (tick.fix) fixes = [...fixes, tick.fix]
    fixes = fixes.filter((f) => tick.nowMs - f.t <= 9000)
    const before = here && fixes.findLast((f) => here.t - f.t >= 5000)
    const dir = here && before ? Math.sign(here.m - before.m) : 0
    const fits = (r: SiteReview, m: number) => !directional || (r.direction === dir && (dir > 0 ? r.fromM > m : r.toM < m))
    const near =
      here && fresh(here, tick.nowMs)
        ? sites
            .filter((r) => usable(r, tick.nowMs) && span(r, here.m) <= trialSettings.staticRadiusM && fits(r, here.m))
            .sort((a, b) => span(a, here.m) - span(b, here.m) || (a.siteId < b.siteId ? -1 : 1))[0]
        : undefined
    if (!near) return shown
    const first = !alerted.has(near.siteId)
    alerted.add(near.siteId)
    return {
      ...shown,
      claims: [
        ...shown.claims,
        { keys: [near.siteId], kind: 'Blind crossing', parts: [{ lo: near.fromM, hi: near.toM }], siteId: near.siteId },
      ],
      announced: first ? [...shown.announced, near.siteId] : shown.announced,
    }
  })
}
export function decide(o: Observation, arm: Arm, link: Link, sites: readonly SiteReview[]): Shown[] {
  if (arm === 'E') return run(o, link, sites)
  const community = run(o, link, [])
  return arm === 'D' ? community : addStatic(o, community, sites, arm === 'N')
}

/** The community decision exactly as src/effectiveness.ts makes it for condition D, without
 * decideCrossing(). The run compares the two on every tick. */
export function referenceCommunity(o: Observation): (string | null)[] {
  let track: Reading[] = []
  return o.ticks.map((tick) => {
    if (tick.fix) track = record(track, tick.fix)
    if (!track.length || !fresh(track.at(-1), tick.nowMs)) return null
    const p = prioritize([...tick.online], track, tick.nowMs)
    return p.ahead ? `ahead ${p.ahead.key}` : p.nearby ? `nearby ${p.nearby.key}` : null
  })
}
export const communityLabel = (c: CommunityDecision) => (c.state === 'suppressed' ? null : `${c.state} ${c.key}`)

// ------------------------------------------------------------------ hidden truth
type Place = { id: string; kind: Kind; m: number; onset: number; dirs: readonly (1 | -1)[]; onParallel: boolean; cleared: boolean }
export type Truth = {
  places: Place[]
  /** True position and travel direction at every tick. */
  m: number[]
  dir: (1 | -1)[]
  t: number[]
}
export function truthOf(s: CrossingScenario, j: Journey, inventory: Inventory): Truth {
  const beside = (m: number) => j.onParallel && m >= inventory.parallel.fromM && m <= inventory.parallel.toM
  const active = s.scenario.hazards.map((h) => ({
    id: h.id, kind: h.kind, m: h.m, onset: h.onset, dirs: s.views[h.id], onParallel: beside(h.m), cleared: false,
  }))
  const taken = new Set(active.map((p) => p.id === 'today' ? s.place.today : p.id))
  // Crossings with a clear view stay in the list, to tell a wrong label from an empty road.
  const clear = inventory.crossings.filter((c) => !taken.has(c.id)).map((c) => ({
    id: c.id, kind: 'Blind crossing' as Kind, m: c.m, onset: 0, dirs: [], onParallel: beside(c.m), cleared: c.blind.length > 0,
  }))
  const t = tickTimes(j.rider)
  const m = t.map((x) => trueM(j.rider, x))
  let dir = j.rider.dir
  return {
    places: [...active, ...clear], t, m,
    dir: m.map((x, i) => {
      const step = (m[i + 1] ?? x) - x
      if (step !== 0) dir = step > 0 ? 1 : -1
      return dir
    }),
  }
}

export type FalseKind =
  | 'wrong-direction' // the view is blocked, but for riders from the other side
  | 'passed' // it was correct for this rider, and is behind now
  | 'pre-onset'
  | 'stale-label' // blocked when reviewed, clear since
  | 'phantom' // no blocked view here for anyone, and none on record
  | 'wrong-road'
export type Verdict = { truth: string; ambiguous: boolean } | { wrong: FalseKind }

/** Scores one displayed claim: "a <kind> matters ahead of me". For a crossing this means
 * a blocked view for my approach direction. The nearest place still ahead is credited. */
export function verdict(c: Claim, truth: Truth, i: number, locked: string | undefined): Verdict {
  const m = truth.m[i]
  const dir = truth.dir[i]
  const t = truth.t[i]
  const off = (p: Place) => Math.min(...c.parts.map((x) => (p.m < x.lo ? x.lo - p.m : p.m > x.hi ? p.m - x.hi : 0)))
  const near = truth.places.filter((p) => p.kind === c.kind && off(p) <= trialSettings.toleranceM)
  const ahead = (p: Place) => (p.m - m) * dir > 0
  const holds = near.filter((p) => !p.onParallel && p.dirs.includes(dir) && p.onset <= t && ahead(p))
  const mid = c.parts.reduce((x, p) => x + (p.lo + p.hi) / 2, 0) / c.parts.length
  const best = holds.sort((a, b) => Math.abs(a.m - mid) - Math.abs(b.m - mid) || (a.id < b.id ? -1 : 1))
  // One alert can be right about one real thing only.
  const hit = locked ? best.find((p) => p.id === locked) : best[0]
  if (hit) return { truth: hit.id, ambiguous: near.filter((p) => p.dirs.length).length > 1 }
  if (locked) return { wrong: 'passed' }
  if (near.some((p) => p.onParallel && p.dirs.includes(dir))) return { wrong: 'wrong-road' }
  if (near.some((p) => p.dirs.includes(dir) && p.onset <= t)) return { wrong: 'passed' }
  if (near.some((p) => p.dirs.includes(dir))) return { wrong: 'pre-onset' }
  if (near.some((p) => p.dirs.length)) return { wrong: 'wrong-direction' }
  return { wrong: near.some((p) => p.cleared) ? 'stale-label' : 'phantom' }
}

// ------------------------------------------------------------------ judging
export type FalseAlert = {
  kind: FalseKind
  at: number
  key: string
  siteId: string | null
  /** Was the record itself true on this day? If so the phone, not the survey, made the error. */
  recordTrue: boolean | null
  hazard: Kind
}
export type Judged = {
  first: Record<string, number>
  /** One per claim and kind of error, as in the locked experiment. */
  falseAlerts: FalseAlert[]
  announcements: number
  /** Alerts that were already wrong at the moment they started. */
  announcedWrong: number
  /** A second alert about the same real place, for instance group and review unmatched. */
  duplicated: number
  ambiguous: number
  /** Policy breaches that must be zero: see gate 1. */
  leaks: number
  repeats: number
}
export function judge(shown: Shown[], truth: Truth, sites: readonly SiteReview[], o: Observation, straight: boolean): Judged {
  const out: Judged = {
    first: {}, falseAlerts: [], announcements: 0, announcedWrong: 0, duplicated: 0, ambiguous: 0, leaks: 0, repeats: 0,
  }
  const locked = new Map<string, string>()
  const flagged = new Set<string>()
  const ambiguous = new Set<string>()
  const told = new Map<string, number>()
  const matched = new Set<string>()
  const recordTrue = (siteId: string | undefined) => {
    const r = sites.find((x) => x.siteId === siteId)
    return r ? truth.places.some((p) => p.kind === 'Blind crossing' && p.dirs.includes(r.direction) && span(r, p.m) <= trialSettings.toleranceM) : null
  }
  shown.forEach((s, i) => {
    const nowMs = o.ticks[i].nowMs
    const verdicts = s.claims.map((c) => {
      const v = verdict(c, truth, i, c.keys.map((k) => locked.get(k)).find((x) => x !== undefined))
      if ('truth' in v) {
        for (const k of c.keys) if (!locked.has(k)) locked.set(k, v.truth)
        out.first[v.truth] ??= truth.t[i]
        if (v.ambiguous) for (const k of c.keys) ambiguous.add(k)
      } else {
        const ids = c.keys.map((k) => `${v.wrong}:${k}`)
        if (!ids.some((id) => flagged.has(id)))
          out.falseAlerts.push({
            kind: v.wrong, at: truth.t[i], key: c.keys.join('+'), siteId: c.siteId ?? null,
            recordTrue: recordTrue(c.siteId), hazard: c.kind,
          })
        for (const id of ids) flagged.add(id)
      }
      if (c.siteId) {
        const r = sites.find((x) => x.siteId === c.siteId)
        if (!r || !usable(r, nowMs)) out.leaks++
      }
      return v
    })
    for (const key of s.announced) {
      out.announcements++
      const at = s.claims.findIndex((c) => c.keys.includes(key))
      const v = verdicts[at]
      if (v && 'truth' in v) told.set(v.truth, (told.get(v.truth) ?? 0) + 1)
      else out.announcedWrong++
      // Gate 1: the same approach to the same record may alert once. A group and a record
      // are one crossing when exactly one usable record for this direction overlaps the group.
      const group = s.community.state === 'ahead' && s.community.key === key ? s.community : null
      const half = crossingSettings.segmentHalfM
      const twin = group && group.kind === 'Blind crossing'
        ? sites.filter((r) => usable(r, nowMs) && r.direction === truth.dir[i] && r.fromM < group.m + half && r.toM > group.m - half)
        : []
      const id = group ? (twin.length === 1 ? twin[0].siteId : null) : key
      if (id && straight) {
        if (matched.has(id)) out.repeats++
        matched.add(id)
      }
    }
  })
  out.duplicated = [...told.values()].reduce((n, x) => n + x - 1, 0)
  out.ambiguous = ambiguous.size
  return out
}

// ------------------------------------------------------------------ one scenario
// The number is the assumed coverage in per cent.
export const armKeys = [
  'D', 'E:0', 'E:50', 'E:100', 'S:50', 'S:100', 'N:50', 'N:100',
  'D2', 'E2:0', 'E2:50', 'E2:100', 'S2:50', 'S2:100', 'N2:50', 'N2:100',
] as const
export type ArmKey = (typeof armKeys)[number]
export const armOf = Object.fromEntries(
  armKeys.map((key) => {
    const [name, share] = key.split(':')
    return [key, { arm: name[0] as Arm, link: name.endsWith('2') ? 'offline' : 'online', coverage: Number(share ?? 0) as Coverage }]
  }),
) as Record<ArmKey, { arm: Arm; link: Link; coverage: Coverage }>
/** Why the phone holds no usable record for a blind crossing when the rider reaches it. */
export type Gap = 'covered' | 'temporary' | 'omitted' | 'draft' | 'wrong-direction' | 'gross-offset' | 'not-installed' | 'expired' | 'withdrawn'
export type Encounter = {
  rider: number
  hazard: string
  place: string
  kind: Kind
  dir: 1 | -1
  arriveAtMs: number
  brakeAtMs: number | null
  /** Per assumed coverage: a usable record for this place and direction is on the phone. */
  reviewed: Record<Coverage, boolean>
  gap: Gap | null
  firstMs: Partial<Record<ArmKey, number>>
  outcome: Record<ArmKey, Outcome>
  /** The phone held matching evidence before the braking point but showed no "ahead" by then. */
  abstained: Record<ArmKey, boolean>
  /** The correct "ahead" is on the screen at the braking point itself. */
  shownAtBrake: Record<ArmKey, boolean>
}
/** Encounters that count for no timing result. */
export type NotScored = { all: number; blindCrossings: number }
export type Traversal = {
  rider: number
  role: Journey['role']
  /** No blind crossing for this rider's direction on the way. */
  negative: boolean
  /** Reached, but with less than 500 m ridden before it. */
  short: NotScored
  /** The rider was really on the parallel road beside the place. */
  beside: NotScored
  judged: Record<ArmKey, Judged>
}
export type TrialResult = {
  seed: number
  index: number
  encounters: Encounter[]
  traversals: Traversal[]
  /** Ticks where a community decision differs from the independent reference or from arm D. */
  communityMismatches: number
  /** Ticks where E without any record differs from D in any way. */
  zeroCoverageMismatches: number
  ticks: number
}

function gapOf(survey: readonly SurveyEntry[], sites: SiteReview[], place: string, dir: 1 | -1, m: number, nowMs: number, temporary: boolean): Gap {
  if (temporary) return 'temporary'
  const covers = (r: SiteReview) => r.direction === dir && span(r, m) <= trialSettings.toleranceM
  if (sites.some((r) => covers(r) && usable(r, nowMs))) return 'covered'
  const e = survey.find((x) => x.crossing === place && x.record && (x.record.direction === dir || x.error === 'wrong-direction'))
  if (!e?.record) return 'omitted'
  if (e.error === 'wrong-direction' || e.error === 'gross-offset') return e.error
  if (e.record.state === 'draft') return 'draft'
  const onPhone = sites.find((r) => r.siteId === e.record?.siteId)
  if (!onPhone) return 'not-installed'
  return onPhone.state === 'withdrawn' ? 'withdrawn' : 'expired'
}

export function runTrial(s: CrossingScenario, inventory: Inventory, survey: readonly SurveyEntry[], arms: readonly ArmKey[] = armKeys): TrialResult {
  const ds = deliveries(s.scenario, true)
  const out: TrialResult = { seed: s.seed, index: s.index, encounters: [], traversals: [], communityMismatches: 0, zeroCoverageMismatches: 0, ticks: 0 }
  s.journeys.forEach((j, rider) => {
    const o = observe(s, ds, j, inventory.parallel)
    const truth = truthOf(s, j, inventory)
    const pack = (c: Coverage) => installed(survey, s.day, c, j.knowsWithdrawals)
    const packs: Record<Coverage, SiteReview[]> = { 0: [], 50: pack(50), 100: pack(100) }
    const straight = j.role !== 'turns-round'
    const shown = {} as Record<ArmKey, Shown[]>
    const judged = {} as Record<ArmKey, Judged>
    for (const key of arms) {
      const { arm, link, coverage } = armOf[key]
      const base = shown[link === 'online' ? 'D' : 'D2']
      shown[key] = (arm === 'S' || arm === 'N') && base ? addStatic(o, base, packs[coverage], arm === 'N') : decide(o, arm, link, packs[coverage])
      judged[key] = judge(shown[key], truth, packs[coverage], o, straight)
    }
    const reference = referenceCommunity(o)
    for (const key of arms) {
      const base = armOf[key].link === 'online' ? reference : shown.D2?.map((x) => communityLabel(x.community))
      if (base) shown[key].forEach((x, i) => {
        if (communityLabel(x.community) !== base[i]) out.communityMismatches++
      })
    }
    // With no record installed, E must be D: same claims, same alerts, same tick.
    for (const [zero, base] of [['E:0', 'D'], ['E2:0', 'D2']] as const)
      if (shown[zero] && shown[base]) shown[zero].forEach((x, i) => {
        if (JSON.stringify(x) !== JSON.stringify(shown[base][i])) out.zeroCoverageMismatches++
      })
    out.ticks += o.ticks.length

    const short: NotScored = { all: 0, blindCrossings: 0 }
    const beside: NotScored = { all: 0, blindCrossings: 0 }
    const skip = (to: NotScored, kind: Kind) => {
      to.all++
      if (kind === 'Blind crossing') to.blindCrossings++
    }
    const mine: Encounter[] = []
    for (const p of truth.places) {
      if (!p.dirs.length) continue
      const passes: { at: number; dir: 1 | -1; brakeAtMs: number | null; ridden: number }[] = []
      if (straight) {
        const ref = brakingReference(j.rider, p.m)
        if (ref.arriveAtMs !== null) passes.push({ at: ref.arriveAtMs, dir: j.rider.dir, brakeAtMs: ref.brakeAtMs, ridden: Math.abs(p.m - j.rider.startM) })
      } else
        // Someone who turns round has no constant speed, so there is no modelled braking point.
        for (let i = 1; i < truth.t.length; i++)
          if ((p.m - truth.m[i - 1]) * (p.m - truth.m[i]) <= 0 && truth.m[i - 1] !== truth.m[i] && truth.m[i] !== p.m)
            passes.push({ at: truth.t[i], dir: truth.dir[i - 1], brakeAtMs: null, ridden: Infinity })
      for (const pass of passes) {
        if (!p.dirs.includes(pass.dir) || p.onset >= pass.at) continue
        if (p.onParallel || pass.ridden < trialSettings.minApproachM) {
          skip(p.onParallel ? beside : short, p.kind)
          continue
        }
        const nowMs = s.epochMs + pass.at
        const covers = (sites: SiteReview[]) =>
          p.kind === 'Blind crossing' && sites.some((r) => usable(r, nowMs) && r.direction === pass.dir && span(r, p.m) <= trialSettings.toleranceM)
        const place = s.place[p.id]
        const e: Encounter = {
          rider, hazard: p.id, place, kind: p.kind, dir: pass.dir, arriveAtMs: pass.at, brakeAtMs: pass.brakeAtMs,
          reviewed: { 0: false, 50: covers(packs[50]), 100: covers(packs[100]) },
          gap: p.kind === 'Blind crossing' ? gapOf(survey, packs[100], place, pass.dir, p.m, nowMs, p.id === 'today') : null,
          firstMs: {}, outcome: {} as Encounter['outcome'], abstained: {} as Encounter['abstained'], shownAtBrake: {} as Encounter['shownAtBrake'],
        }
        const last = pass.brakeAtMs === null ? -1 : truth.t.findLastIndex((t) => t <= (pass.brakeAtMs as number))
        for (const key of arms) {
          const first = judged[key].first[p.id] ?? null
          if (first !== null) e.firstMs[key] = first
          e.outcome[key] = score(first, { arriveAtMs: pass.at, brakeAtMs: pass.brakeAtMs }).outcome
          const { arm, link, coverage } = armOf[key]
          e.abstained[key] = false
          e.shownAtBrake[key] = last >= 0 && shown[key][last].claims.some((c) => {
            const v = verdict(c, truth, last, undefined)
            return 'truth' in v && v.truth === p.id
          })
          if (pass.brakeAtMs === null || e.outcome[key] === 'timely') continue
          const sites = arm === 'D' || p.kind !== 'Blind crossing' ? [] : packs[coverage].filter((r) => r.direction === pass.dir && span(r, p.m) <= trialSettings.toleranceM)
          for (let i = last; i >= 0 && !e.abstained[key]; i--) {
            if (Math.abs(p.m - truth.m[i]) > crossingSettings.horizonM) break
            e.abstained[key] =
              sites.some((r) => usable(r, o.ticks[i].nowMs)) ||
              o.ticks[i][link].some((x) => x.confirmed && x.kind === p.kind && Math.abs(x.m - p.m) <= trialSettings.toleranceM)
          }
        }
        mine.push(e)
      }
    }
    out.encounters.push(...mine)
    const meets = truth.places.some((p) => p.kind === 'Blind crossing' && !p.onParallel && truth.m.some((m, i) =>
      i > 0 && p.dirs.includes(truth.dir[i]) && (p.m - truth.m[i - 1]) * (p.m - m) <= 0 && p.onset < truth.t[i]))
    out.traversals.push({ rider, role: j.role, negative: !meets, short, beside, judged })
  })
  return out
}

// ------------------------------------------------------------------ the locked generator
/** Arm D of this file on a scenario of the original experiment, for the equivalence check. */
export function lockedD(scenario: Scenario) {
  const ds = deliveries(scenario, true)
  return scenario.riders.map((rider) => {
    const o = observe({ epochMs: 0, scenario }, ds, { rider, ambiguityDetected: false, cutMs: Infinity }, null)
    const t = tickTimes(rider)
    const truth: Truth = {
      t, m: t.map((x) => trueM(rider, x)), dir: t.map(() => rider.dir),
      places: scenario.hazards.map((h) => ({ id: h.id, kind: h.kind, m: h.m, onset: h.onset, dirs: [1, -1], onParallel: false, cleared: false })),
    }
    const judged = judge(decide(o, 'D', 'online', []), truth, [], o, true)
    return { rider: rider.id, first: judged.first, falseAlerts: judged.falseAlerts }
  })
}

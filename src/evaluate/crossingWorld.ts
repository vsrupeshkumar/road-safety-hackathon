// The synthetic world for the Crossing Check experiment (docs/Crossing-Protocol.md).
//
// Three separate steps, each with its own seed, in this order:
//   1. inventory  where crossings are and which approach has a blocked view (hidden truth)
//   2. survey     what a fallible human review wrote down, once, with dates and errors
//   3. journeys   scenarios of riders, reports, noise and outages
// The survey never sees a scenario, and a scenario never edits a record. All rates are
// assumptions chosen for plausibility. None was measured on NH 16.
import { corridorId, geometryVersion, siteSchema, type SiteReview } from '../crossing.ts'
import type { ReportPlan, RiderPlan, Scenario, TruthHazard } from '../effectiveness.ts'
import type { Kind } from '../engine.ts'
import { batchRanges as B, rng } from '../presets.ts'
import { lengthM } from '../route.ts'

export const worldVersion = 'crossing-world/1'
export const dayMs = 24 * 60 * 60 * 1000
const min = 60000
/** Day 0 of the study, 07:00 in Bhubaneswar. A label for the fixtures. */
export const studyStartMs = Date.UTC(2027, 0, 4, 1, 30)

export const worldSeeds = { inventory: 20261201, survey: 20261202, coverage: 20261203 } as const
/** Every number here is an assumption. Error counts are fixed, not drawn, so that the one
 * fixed inventory contains each kind of mistake. */
export const worldAssumptions = {
  studyDays: 120,
  blindCrossings: 10,
  closePairGapM: [70, 110],
  clearCrossings: 4,
  minSpacingM: 200,
  /** Shares of blind crossings blocked for one approach only, the rest for both. */
  oneDirectionShare: 0.8,
  /** Blind crossings whose view is cleared during the study. */
  clearedCrossings: 2,
  parallelRoadLengthM: 500,
  // survey
  omittedShare: 0.15,
  wrongDirectionRecords: 1,
  grossOffsetRecords: 1,
  grossOffsetM: [60, 150],
  offsetSigmaM: 8,
  intervalHalfM: [10, 30],
  clearViewMislabelled: 1,
  neverExisted: 1,
  secondRoundShare: 0.2,
  firstRoundDay: [-60, -5],
  secondRoundDay: [15, 60],
  validityDays: [90, 180],
  installLagDays: [0, 14],
  withdrawalLagDays: [7, 45],
  // journeys
  phoneKnowsWithdrawal: 0.7,
  temporaryObstruction: 0.25,
  roadHazards: [1, 3],
  roadHazardNearCrossing: 0.5,
  onsetMin: [0, 10],
  turnsRound: 0.1,
  onParallelRoad: 0.2,
  ambiguityDetected: 0.9,
  /** Recipient's data cut, seconds relative to the start of the ride. */
  cutS: [-600, 60],
} as const
const W = worldAssumptions

const draws = (seed: number) => {
  const r = rng(seed)
  const u = (lo: number, hi: number) => lo + (hi - lo) * r()
  const gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r())
  const shuffle = <T>(xs: readonly T[]) => {
    const out = [...xs]
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1))
      ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out
  }
  const side = (): 1 | -1 => (r() < 0.5 ? 1 : -1)
  return { r, u, gauss, shuffle, side }
}

// ------------------------------------------------------------------ 1. truth
export type Crossing = {
  id: string
  m: number
  /** Approach directions with a blocked view on day 0. Empty for an ordinary crossing. */
  blind: (1 | -1)[]
  /** From this study day on the view is clear. */
  clearedOnDay: number | null
}
export type Inventory = { seed: number; crossings: Crossing[]; parallel: { fromM: number; toM: number } }
export function makeInventory(seed: number = worldSeeds.inventory): Inventory {
  const { r, u, shuffle, side } = draws(seed)
  const spots: number[] = []
  const single = W.blindCrossings - 1
  while (spots.length < single + W.clearCrossings) {
    const m = Math.round(u(250, lengthM - 250))
    if (spots.every((x) => Math.abs(x - m) >= W.minSpacingM)) spots.push(m)
  }
  const views = (): (1 | -1)[] => (r() < W.oneDirectionShare ? [side()] : [1, -1])
  const blind = spots.slice(0, single).map((m) => ({ m, blind: views() }))
  // The tenth stands close behind another one, so that two crossings share one approach.
  const first = blind[0]
  blind.push({ m: first.m + Math.round(u(W.closePairGapM[0], W.closePairGapM[1])), blind: [...first.blind] })
  const cleared = new Map(
    shuffle(blind.map((_, i) => i)).slice(0, W.clearedCrossings).map((i) => [i, Math.round(u(10, W.studyDays - 10))]),
  )
  const all = [
    ...blind.map((c, i) => ({ ...c, clearedOnDay: cleared.get(i) ?? null })),
    ...spots.slice(single).map((m) => ({ m, blind: [] as (1 | -1)[], clearedOnDay: null })),
  ].sort((a, b) => a.m - b.m)
  const from = Math.round(u(500, lengthM - 1000))
  return {
    seed,
    crossings: all.map((c, i) => ({ id: `x${String(i + 1).padStart(2, '0')}`, ...c })),
    parallel: { fromM: from, toM: from + W.parallelRoadLengthM },
  }
}
export const blindOn = (c: Crossing, day: number): (1 | -1)[] =>
  c.clearedOnDay !== null && day >= c.clearedOnDay ? [] : c.blind

// ------------------------------------------------------------------ 2. survey
export type SurveyError = 'none' | 'omitted' | 'wrong-direction' | 'gross-offset' | 'clear-view' | 'never-existed'
export type SurveyEntry = {
  /** null: the surveyor missed this approach. */
  record: SiteReview | null
  /** What the entry was meant to describe. For the evaluator only. */
  crossing: string | null
  error: SurveyError
  installedOnDay: number
  withdrawnOnDay: number | null
  /** Order in which records enter a partial pack. */
  packRank: number
}
export function makeSurvey(inventory: Inventory, seed: number = worldSeeds.survey, coverageSeed: number = worldSeeds.coverage): SurveyEntry[] {
  const { r, u, gauss, shuffle, side } = draws(seed)
  const approaches = shuffle(inventory.crossings.flatMap((c) => c.blind.map((dir) => ({ c, dir }))))
  const errors = new Map<(typeof approaches)[number], SurveyError>()
  const assign = (error: SurveyError, count: number, allowed: (a: (typeof approaches)[number]) => boolean = () => true) => {
    for (const a of approaches.filter((x) => !errors.has(x) && allowed(x)).slice(0, count)) errors.set(a, error)
  }
  assign('omitted', Math.round(W.omittedShare * approaches.length))
  assign('wrong-direction', W.wrongDirectionRecords, (a) => a.c.blind.length === 1)
  assign('gross-offset', W.grossOffsetRecords)

  let serial = 0
  let drafted = false
  const entry = (m: number, dir: 1 | -1, error: SurveyError, c: Crossing | null): SurveyEntry => {
    const shift = error === 'gross-offset' ? side() * u(W.grossOffsetM[0], W.grossOffsetM[1]) : W.offsetSigmaM * gauss()
    const half = u(W.intervalHalfM[0], W.intervalHalfM[1])
    const second = r() < W.secondRoundShare
    const round = second ? W.secondRoundDay : W.firstRoundDay
    const day = Math.round(u(round[0], round[1]))
    const valid = Math.round(u(W.validityDays[0], W.validityDays[1]))
    const lag = Math.round(u(W.installLagDays[0], W.installLagDays[1]))
    const withdrawal = Math.round(u(W.withdrawalLagDays[0], W.withdrawalLagDays[1]))
    // One missed approach was started and never finished: its draft must never warn.
    const draft = error === 'omitted' && !drafted
    drafted ||= draft
    const record: SiteReview = {
      schema: siteSchema,
      siteId: `survey-${String(++serial).padStart(2, '0')}`,
      corridorId,
      geometryVersion,
      revision: 1,
      direction: error === 'wrong-direction' ? (-dir as 1 | -1) : dir,
      fromM: Math.max(0, Math.round(m + shift - half)),
      toM: Math.min(lengthM, Math.round(m + shift + half)),
      reason: 'obstructed-view',
      source: 'synthetic-review',
      state: draft ? 'draft' : 'reviewed',
      reviewedAtMs: studyStartMs + day * dayMs,
      expiresAtMs: studyStartMs + (day + valid) * dayMs,
    }
    return {
      record: error === 'omitted' && !draft ? null : record,
      crossing: c?.id ?? null,
      error,
      installedOnDay: day + lag,
      withdrawnOnDay: c && c.clearedOnDay !== null ? c.clearedOnDay + withdrawal : null,
      packRank: 0,
    }
  }
  const out = approaches.map((a) => entry(a.c.m, a.dir, errors.get(a) ?? 'none', a.c))
  for (const c of shuffle(inventory.crossings.filter((x) => !x.blind.length)).slice(0, W.clearViewMislabelled))
    out.push(entry(c.m, side(), 'clear-view', c))
  for (let i = 0; i < W.neverExisted; ) {
    const m = u(250, lengthM - 250)
    if (inventory.crossings.some((c) => Math.abs(c.m - m) < 150)) continue
    out.push(entry(m, side(), 'never-existed', null))
    i++
  }
  // A review made after the view was cleared would have seen a clear view.
  const seen = out.filter((e) => {
    const c = inventory.crossings.find((x) => x.id === e.crossing)
    const day = e.record ? (e.record.reviewedAtMs - studyStartMs) / dayMs : 0
    return !c || c.clearedOnDay === null || day < c.clearedOnDay
  })
  const packed = draws(coverageSeed).shuffle(seen.filter((e) => e.record))
  packed.forEach((e, i) => {
    e.packRank = i
  })
  return seen
}

export type Coverage = 0 | 50 | 100
/** The records on one phone on one day. Partial packs are nested: 50 is part of 100. */
export function installed(survey: readonly SurveyEntry[], day: number, coverage: Coverage, knowsWithdrawals: boolean): SiteReview[] {
  const total = survey.filter((e) => e.record).length
  const keep = Math.ceil((total * coverage) / 100)
  return survey.flatMap((e) => {
    if (!e.record || e.packRank >= keep || day < e.installedOnDay) return []
    const gone = knowsWithdrawals && e.withdrawnOnDay !== null && day >= e.withdrawnOnDay
    return [gone ? { ...e.record, revision: 2, state: 'withdrawn' as const } : e.record]
  })
}

// ------------------------------------------------------------------ 3. journeys
export type Journey = {
  rider: RiderPlan
  role: 'approach' | 'turns-round' | 'departing'
  /** Truly on the parallel road wherever there is one. */
  onParallel: boolean
  /** Whether the map matcher admits the ambiguity on that stretch. */
  ambiguityDetected: boolean
  knowsWithdrawals: boolean
  /** Used only in the recipient-disconnected experiment. */
  cutMs: number
}
export type CrossingScenario = {
  id: string
  seed: number
  index: number
  day: number
  epochMs: number
  /** For the existing delivery model: hazards, reports and riders in its own format. */
  scenario: Scenario
  /** Approach directions for which each hazard matters. Hidden truth. */
  views: Record<string, (1 | -1)[]>
  /** The physical place of each hazard, for the site-level analysis. */
  place: Record<string, string>
  journeys: Journey[]
}
const riderTicks = 150

export function makeScenario(inventory: Inventory, seed: number, index: number): CrossingScenario {
  const { r, u, gauss, side } = draws(seed * 1009 + index)
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]
  const day = Math.floor(u(0, W.studyDays))
  const focus = u(1300, lengthM - 1300)
  const hazards: TruthHazard[] = []
  const views: CrossingScenario['views'] = {}
  const place: CrossingScenario['place'] = {}
  const add = (id: string, kind: Kind, m: number, onset: number, dirs: (1 | -1)[], where: string) => {
    hazards.push({ id, kind, m, onset })
    views[id] = dirs
    place[id] = where
  }
  for (const c of inventory.crossings) {
    const dirs = blindOn(c, day)
    if (dirs.length) add(c.id, 'Blind crossing', c.m, 0, dirs, c.id)
  }
  // A view blocked for today only, for instance by a parked lorry. No survey could know.
  const temporary = r() < W.temporaryObstruction
  const clear = pick(inventory.crossings.filter((c) => !c.blind.length))
  const blockedAt = Math.round(u(W.onsetMin[0], W.onsetMin[1]) * min)
  const blockedFor = side()
  if (temporary) add('today', 'Blind crossing', clear.m, blockedAt, [blockedFor], clear.id)
  const count = Math.floor(u(W.roadHazards[0], W.roadHazards[1] + 1))
  for (let i = 0; i < count; i++) {
    const near = r() < W.roadHazardNearCrossing
    const at = near ? pick(inventory.crossings).m + side() * u(20, 150) : focus + u(-600, 600)
    add(`road-${i + 1}`, r() < 0.5 ? 'Pothole' : 'Loose gravel', Math.round(Math.min(lengthM - 50, Math.max(50, at))),
      Math.round(u(W.onsetMin[0], W.onsetMin[1]) * min), [1, -1], `road-${i + 1}`)
  }

  // Every hazard gets the participation of the original batch: 1 to 5 reporting profiles.
  const reports: ReportPlan[] = []
  for (const h of hazards) {
    const n = Math.floor(u(B.reportersPerHazard[0], B.reportersPerHazard[1] + 1))
    for (let i = 0; i < n; i++) {
      const online = r() < B.sourceOnlineProbability
      const reconnects = !online && r() >= B.neverReconnectProbability
      const observedAt = h.onset + Math.round(u(0.5, 20) * min)
      const peerHere = !online && r() < B.peerPresentProbability
      reports.push({
        profile: `${h.id}-R${i + 1}`,
        hazard: h.id,
        observedAt,
        errorM: Math.round(B.locationErrorSigmaM * gauss()),
        online,
        reconnectAt: reconnects ? observedAt + Math.round(u(B.reconnectDelayMin[0], B.reconnectDelayMin[1]) * min) : null,
        peer: peerHere
          ? {
              availableAt: observedAt + Math.round(u(B.peerFoundAfterMin[0], B.peerFoundAfterMin[1]) * min),
              handlingMs: Math.round(u(B.handlingS[0], B.handlingS[1]) * 1000),
              online: r() < B.peerHasServiceProbability,
            }
          : null,
        uploadMs: Math.round(u(1, 6) * 1000),
      })
    }
  }

  const noise = (sigma: number) => Array.from({ length: 240 }, () => Math.round(sigma * gauss() * 10) / 10)
  const phone = (startAt: number) => ({
    onParallel: r() < W.onParallelRoad,
    ambiguityDetected: r() < W.ambiguityDetected,
    knowsWithdrawals: r() < W.phoneKnowsWithdrawal,
    cutMs: startAt + Math.round(u(W.cutS[0], W.cutS[1]) * 1000),
  })
  const journeys: Journey[] = []
  for (let i = 0; i < 3; i++) {
    const dir = side()
    const kph = Math.round(u(B.riderKph[0], B.riderKph[1]))
    const startAt = Math.round(u(5, 40) * min)
    const accuracy = Math.round(u(B.accuracyM[0], B.accuracyM[1]))
    const lead = u(600, 1200)
    const outageAt = startAt + Math.round(u(0.4, 0.95) * (lead / (kph / 3.6))) * 1000
    const outages: [number, number][] = r() < B.outageProbability ? [[outageAt, outageAt + B.outageS * 1000]] : []
    const turns = r() < W.turnsRound
    const turnS = Math.round(u(40, 110))
    const startM = Math.round(focus - dir * lead)
    const v = kph / 3.6
    const rider: RiderPlan = {
      id: `Rider ${i + 1}`, startM, dir, startAt, kph,
      wet: r() < B.wetProbability, accuracy, noiseM: noise(accuracy / 2), outages,
      speedKnown: !turns, pollPhaseMs: Math.round(u(0, 5) * 1000),
    }
    // Three seconds standing still, then back the same way.
    if (turns)
      rider.trace = Array.from({ length: riderTicks + 1 }, (_, k) => [
        k * 1000,
        startM + dir * v * (k <= turnS ? k : k <= turnS + 3 ? turnS : 2 * turnS + 3 - k),
      ])
    journeys.push({ rider, role: turns ? 'turns-round' : 'approach', ...phone(startAt) })
  }
  // One rider who has just passed a crossing, as in the original batch.
  const passed = pick(inventory.crossings)
  const away = side()
  const inside = passed.m + away * 150 > 0 && passed.m + away * 150 < lengthM
  const dir = inside ? away : (-away as 1 | -1)
  const startAt = Math.round(u(5, 40) * min)
  journeys.push({
    rider: {
      id: 'Departing rider', startM: passed.m + dir * 150, dir, startAt, kph: 35, wet: false, accuracy: 12,
      noiseM: noise(6), outages: [], speedKnown: true, pollPhaseMs: 1000,
    },
    role: 'departing',
    ...phone(startAt),
  })
  const id = `crossing-${seed}-${index}`
  return {
    id, seed, index, day, epochMs: studyStartMs + day * dayMs, views, place, journeys,
    scenario: {
      id, title: `Crossing batch ${seed} #${index}`, story: 'Randomised synthetic scenario.',
      provenance: `Synthetic scenario generated by code (${worldVersion}).`,
      hazards, reports, riders: journeys.map((j) => j.rider),
    },
  }
}

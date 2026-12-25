// Did the right warning arrive before the modelled braking point?
//
// A deterministic, event-driven replay. One hidden ground truth per scenario
// (hazard positions, rider trajectories, outages) lives only in the evaluator.
// Each condition sees the same reports, the same clocks and the same random draws:
//   A  no warning
//   B  simple proximity: nearest confirmed group spot within 300 m, no direction
//   C  RoadRelay: production prioritize() with ordinary delivery; an offline
//      source waits to reconnect
//   D  C plus peer forwarding: a stationary second participant with service
//      relays the signed code after a human handling delay
// Votes are aggregated exactly as scripts/relay.mjs does (one per profile per
// 50 m segment and type, observed_at = min(at, receipt), exclusive 15 min
// lifetime). The rider receives what the live client would: segment centres,
// counts, and confirmation at three distinct profiles, polled every 5 s.
// The trajectory never changes in response to a warning, so this measures warning
// availability and timing, not crash reduction or behaviour.
import { prioritize, record, type Reading } from './approach.ts'
import type { Kind } from './engine.ts'
import { liveSettings, timingSettings } from './settings.ts'
import { lengthM } from './route.ts'

export type Condition = 'A' | 'B' | 'C' | 'D'
export const conditions: Condition[] = ['A', 'B', 'C', 'D']
export const conditionNames: Record<Condition, string> = {
  A: 'No warning',
  B: 'Simple proximity (300 m, no direction)',
  C: 'RoadRelay, ordinary delivery',
  D: 'RoadRelay with peer forwarding',
}
export type TruthHazard = { id: string; kind: Kind; m: number; onset: number }
export type ReportPlan = {
  profile: string
  hazard: string | null // null: a false report with no real hazard
  kind?: Kind
  observedAt: number
  /** Reported along-route position minus truth, metres. */
  errorM: number
  online: boolean
  /** Time the source regains data. null: never within the scenario. */
  reconnectAt: number | null
  /** A second participant with service, if one is physically present. */
  peer: { availableAt: number; handlingMs: number; online: boolean } | null
  uploadMs: number
}
export type RiderPlan = {
  id: string
  /** Along-route start, metres, and direction: +1 toward Vani Vihar. */
  startM: number
  dir: 1 | -1
  startAt: number
  kph: number
  wet: boolean | null
  accuracy: number
  /** Gaussian noise in metres added to each reading. */
  noiseM: number[]
  /** [from, to) ms windows with no GPS reading. */
  outages: [number, number][]
  speedKnown: boolean
  /** Recorded trace instead of a constant-speed trajectory: [ms from start, m]. */
  trace?: [number, number][]
  pollPhaseMs: number
  speech?: 'available' | 'muted' | 'unsupported'
}
export type Scenario = {
  id: string
  title: string
  story: string
  provenance: string
  hazards: TruthHazard[]
  reports: ReportPlan[]
  riders: RiderPlan[]
  /** Event markers shown on the timeline only. */
  notes?: { at: number; text: string }[]
}

// ---------------------------------------------------------------- delivery
export type Delivery = {
  profile: string
  segment: number
  kind: Kind
  at: number
  receivedAt: number
  path: 'direct' | 'reconnect' | 'peer'
  hazard: string | null
}
const lifetime = liveSettings.voteLifetimeMs
const segmentOf = (m: number) =>
  Math.min(Math.ceil(lengthM / 50) - 1, Math.max(0, Math.floor(m / 50)))

export function deliveries(s: Scenario, peers: boolean): Delivery[] {
  const out: Delivery[] = []
  for (const r of s.reports) {
    const h = s.hazards.find((x) => x.id === r.hazard)
    const kind = (h?.kind ?? r.kind ?? 'Pothole') as Kind
    const m = (h?.m ?? 0) + r.errorM
    const base = { profile: r.profile, segment: segmentOf(m), kind, at: r.observedAt, hazard: r.hazard }
    const tries: { t: number; path: Delivery['path'] }[] = []
    if (r.online) tries.push({ t: r.observedAt + r.uploadMs, path: 'direct' })
    else if (r.reconnectAt !== null) tries.push({ t: Math.max(r.reconnectAt, r.observedAt) + r.uploadMs, path: 'reconnect' })
    if (peers && !r.online && r.peer?.online)
      tries.push({ t: Math.max(r.peer.availableAt, r.observedAt) + r.peer.handlingMs + r.uploadMs, path: 'peer' })
    for (const x of tries) {
      // The server refuses a vote whose observation is already 15 min old.
      if (x.t - r.observedAt >= lifetime) continue
      out.push({ ...base, receivedAt: x.t, path: x.path })
    }
  }
  return out.sort((a, b) => a.receivedAt - b.receivedAt || (a.profile < b.profile ? -1 : 1))
}

/** The server's aggregate at time t, as scripts/relay.mjs computes it. */
export function serverState(ds: Delivery[], t: number) {
  const votes = new Map<string, { segment: number; kind: Kind; observed: number; profile: string }>()
  for (const d of ds) {
    if (d.receivedAt > t) continue
    const key = `${d.profile}:${d.segment}:${d.kind}`
    const observed = Math.min(d.at, d.receivedAt)
    const prior = votes.get(key)
    // ON CONFLICT ... WHERE excluded.at > votes.at: a duplicate never refreshes.
    if (!prior || observed > prior.observed) votes.set(key, { segment: d.segment, kind: d.kind, observed, profile: d.profile })
  }
  const groups = new Map<string, { segment: number; kind: Kind; count: number; oldest: number; latest: number }>()
  for (const v of votes.values()) {
    if (v.observed <= t - lifetime || v.observed > t) continue
    const key = `${v.segment}-${v.kind}`
    const g = groups.get(key) ?? { segment: v.segment, kind: v.kind, count: 0, oldest: Infinity, latest: -Infinity }
    g.count++
    g.oldest = Math.min(g.oldest, v.observed)
    g.latest = Math.max(g.latest, v.observed)
    groups.set(key, g)
  }
  return [...groups.values()].sort((a, b) => a.segment - b.segment)
}

// ---------------------------------------------------------------- riders
export type Gaussian = () => number
export function trueM(r: RiderPlan, t: number) {
  const dt = t - r.startAt
  if (r.trace) {
    const pts = r.trace
    if (dt <= pts[0][0]) return pts[0][1]
    for (let i = 1; i < pts.length; i++) {
      if (dt <= pts[i][0]) {
        const f = (dt - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0])
        return pts[i - 1][1] + f * (pts[i][1] - pts[i - 1][1])
      }
    }
    return pts[pts.length - 1][1]
  }
  return r.startM + r.dir * (r.kph / 3.6) * (dt / 1000)
}
export const traceHasReading = (r: RiderPlan, t: number) =>
  !r.trace || r.trace.some(([ms]) => Math.abs(ms - (t - r.startAt)) < 1)
export const riderEnd = (r: RiderPlan) =>
  r.startAt + (r.trace ? r.trace[r.trace.length - 1][0] : 150000)

export function stopDistance(kph: number, wet: boolean | null, reaction = timingSettings.reactionSeconds) {
  const v = kph / 3.6
  const a =
    wet === null ? timingSettings.unknownDeceleration : wet ? timingSettings.wetDeceleration : timingSettings.dryDeceleration
  return v * reaction + (v * v) / (2 * a)
}

export type Encounter = {
  scenario: string
  rider: string
  hazard: string
  kind: Kind
  eligible: boolean
  arriveAt: number | null
  brakeAt: number | null
  /** Earliest time the rider's client could hold a confirmed spot for this hazard. */
  availableAt: number | null
  quorumAt: number | null
  firstReceiptAt: number | null
}
export type Outcome = {
  condition: Condition
  encounter: Encounter
  firstCorrectAt: number | null
  status: 'timely' | 'late' | 'missed' | 'not-eligible'
  leadS: number | null
  uncertainS: number
}
export type FalseAlert = { condition: Condition; scenario: string; rider: string; at: number; kind: 'wrong-hazard' | 'passed' | 'phantom' | 'wrong-direction' }

export type Spot = { m: number; key: string; count: number; kind: Kind; confirmed: boolean; last: number }
export function spotsAt(ds: Delivery[], pollAt: number): Spot[] {
  return serverState(ds, pollAt).map((g) => ({
    m: Math.min(lengthM, g.segment * 50 + 25),
    key: `${g.segment}-${g.kind}`,
    count: g.count,
    kind: g.kind,
    confirmed: g.count >= liveSettings.quorum,
    last: g.latest,
  }))
}
// Map a spot back to the nearest real hazard of its type within 50 m (evaluator only).
function truthOf(s: Scenario, spot: { m: number; kind: Kind }) {
  let best: TruthHazard | undefined
  for (const h of s.hazards)
    if (h.kind === spot.kind && Math.abs(h.m - spot.m) <= 50 && (!best || Math.abs(h.m - spot.m) < Math.abs(best.m - spot.m))) best = h
  return best
}

export type TimelineEvent = { at: number; label: string; condition?: Condition; rider?: string }
export type RunResult = {
  scenario: Scenario
  outcomes: Outcome[]
  falseAlerts: FalseAlert[]
  timeline: TimelineEvent[]
  deliveries: Record<'C' | 'D', Delivery[]>
  votesAccepted: Record<'C' | 'D', number>
  frames: Record<string, { t: number; trueM: number; readM: number | null; dir: number; shown: string | null; state: string }[]>
}

export const pollMs = 5000
export function runScenario(s: Scenario, options: { frames?: boolean } = {}): RunResult {
  const dsC = deliveries(s, false)
  const dsD = deliveries(s, true)
  const outcomes: Outcome[] = []
  const falseAlerts: FalseAlert[] = []
  const timeline: TimelineEvent[] = []
  const frames: RunResult['frames'] = {}
  for (const h of s.hazards) timeline.push({ at: h.onset, label: `${h.kind} appears (hidden truth)` })
  for (const r of s.reports)
    timeline.push({ at: r.observedAt, label: `${r.profile} observes ${r.hazard ?? 'nothing (false report)'}${r.online ? '' : ' · no mobile data'}` })
  for (const [c, ds] of [['C', dsC], ['D', dsD]] as const)
    for (const d of ds) timeline.push({ at: d.receivedAt, label: `Server receives ${d.profile} via ${d.path}`, condition: c })
  for (const n of s.notes ?? []) timeline.push({ at: n.at, label: n.text })

  for (const rider of s.riders) {
    const end = riderEnd(rider)
    // Encounters: real hazards ahead of the rider's start in its direction.
    const encounters: Encounter[] = s.hazards.map((h) => {
      let arriveAt: number | null = null
      for (let t = rider.startAt; t <= end; t += 100) {
        const m = trueM(rider, t)
        if ((h.m - m) * rider.dir <= 0 && (h.m - trueM(rider, rider.startAt)) * rider.dir > 0) {
          arriveAt = t
          break
        }
      }
      const eligible = arriveAt !== null && h.onset < arriveAt
      const brakeAt = arriveAt === null ? null : arriveAt - (stopDistance(rider.kph, rider.wet) / (rider.kph / 3.6)) * 1000
      return { scenario: s.id, rider: rider.id, hazard: h.id, kind: h.kind, eligible, arriveAt, brakeAt, availableAt: null, quorumAt: null, firstReceiptAt: null }
    })
    // Availability and quorum for the record (condition D delivery, the earliest).
    for (const e of encounters) {
      const first = dsD.filter((d) => d.hazard === e.hazard)
      e.firstReceiptAt = first.length ? first[0].receivedAt : null
      for (const t of [...new Set(dsD.map((d) => d.receivedAt))].sort((a, b) => a - b)) {
        const h = s.hazards.find((x) => x.id === e.hazard) as TruthHazard
        if (spotsAt(dsD, t).some((sp) => sp.confirmed && truthOf(s, sp) === h)) {
          e.quorumAt = t
          break
        }
      }
    }
    for (const c of conditions) {
      const ds = c === 'D' ? dsD : dsC
      let track: Reading[] = []
      const first = new Map<string, number>()
      const uncertain = new Map<string, number>()
      const available = new Map<string, number>()
      const flagged = new Set<string>()
      const frame: RunResult['frames'][string] = []
      let lastRead: Reading | undefined
      for (let t = rider.startAt; t <= end; t += 1000) {
        const m = trueM(rider, t)
        if (m < 0 || m > lengthM) break
        const k = Math.round((t - rider.startAt) / 1000)
        const outage = rider.outages.some(([a, b]) => t >= a && t < b)
        let read: Reading | undefined
        if (!outage && traceHasReading(rider, t)) {
          const noise = rider.noiseM[k % rider.noiseM.length] ?? 0
          read = { t, m: m + noise, accuracy: rider.accuracy, speed: rider.speedKnown ? rider.kph / 3.6 : null }
          track = record(track, read)
          lastRead = read
        }
        const poll = Math.floor((t - rider.pollPhaseMs) / pollMs) * pollMs + rider.pollPhaseMs
        const spots = c === 'A' ? [] : spotsAt(ds, poll)
        for (const sp of spots) {
          const h = truthOf(s, sp)
          if (sp.confirmed && h && !available.has(h.id)) available.set(h.id, t)
        }
        let shown: Spot | undefined
        let dirShown = 0
        let state = 'none'
        if (c === 'B') {
          // Latest fresh reading, nearest confirmed spot within 300 m either way.
          if (lastRead && t - lastRead.t <= 5000) {
            const lr = lastRead
            shown = spots
              .filter((sp) => sp.confirmed && Math.abs(sp.m - lr.m) <= 300)
              .sort((a, b) => Math.abs(a.m - lr.m) - Math.abs(b.m - lr.m))[0]
            state = shown ? 'proximity' : 'none'
          } else state = 'paused'
        } else if (c !== 'A') {
          const w = track.length ? prioritize(spots, track, t) : undefined
          const fresh = !!lastRead && t - lastRead.t <= 5000
          if (w && fresh) {
            dirShown = w.dir
            shown = w.ahead ?? w.nearby
            state = w.ahead ? 'ahead' : w.nearby ? 'uncertain' : w.dir ? 'clear-of-confirmed' : 'direction-uncertain'
          } else state = 'paused'
        }
        if (shown) {
          const h = truthOf(s, shown)
          const ahead = h && (h.m - m) * rider.dir > 0
          const directional = c === 'B' || state === 'ahead'
          if (h && ahead && directional) {
            if (!first.has(h.id)) first.set(h.id, t)
          } else if (h && ahead) {
            uncertain.set(h.id, (uncertain.get(h.id) ?? 0) + 1)
          } else {
            const kind: FalseAlert['kind'] = !h ? 'phantom' : c === 'B' ? 'passed' : state === 'ahead' ? 'wrong-direction' : 'passed'
            // Uncertain proximity about a passed hazard is informational, not a false directional alert.
            const id = `${kind}:${shown.key}`
            if ((directional || !h) && !flagged.has(id)) {
              flagged.add(id)
              falseAlerts.push({ condition: c, scenario: s.id, rider: rider.id, at: t, kind })
            }
          }
        }
        if (options.frames)
          frame.push({ t, trueM: Math.round(m), readM: read ? Math.round(read.m) : null, dir: dirShown, shown: shown ? `${shown.kind} @${shown.m}` : null, state })
      }
      if (options.frames) frames[`${c}:${rider.id}`] = frame
      for (const e of encounters) {
        const enc = { ...e, availableAt: available.get(e.hazard) ?? e.availableAt }
        const at = first.get(e.hazard) ?? null
        let status: Outcome['status'] = 'not-eligible'
        if (e.eligible && e.arriveAt !== null && e.brakeAt !== null)
          status = at === null || at >= e.arriveAt ? 'missed' : at <= e.brakeAt ? 'timely' : 'late'
        outcomes.push({
          condition: c,
          encounter: enc,
          firstCorrectAt: at,
          status,
          leadS: at !== null && e.brakeAt !== null ? Math.round((e.brakeAt - at) / 100) / 10 : null,
          uncertainS: uncertain.get(e.hazard) ?? 0,
        })
        if (at !== null) timeline.push({ at, label: `${rider.id} sees ${e.kind} ahead`, condition: c, rider: rider.id })
      }
    }
    for (const e of encounters)
      if (e.brakeAt !== null && e.eligible) timeline.push({ at: e.brakeAt, label: `${rider.id} modelled braking point for ${e.kind}`, rider: rider.id })
  }
  const accepted = (ds: Delivery[]) => new Set(ds.map((d) => `${d.profile}:${d.segment}:${d.kind}`)).size
  timeline.sort((a, b) => a.at - b.at)
  return {
    scenario: s,
    outcomes,
    falseAlerts,
    timeline,
    deliveries: { C: dsC, D: dsD },
    votesAccepted: { C: accepted(dsC), D: accepted(dsD) },
    frames,
  }
}

// ---------------------------------------------------------------- summary
export type Summary = {
  condition: Condition
  eligible: number
  timely: number
  late: number
  missed: number
  timelyPer100: number | null
  confirmedBeforeBrake: number
  timelyGivenConfirmed: number | null
  medianLeadS: number | null
  p10LeadS: number | null
  falseAlerts: number
  falsePer100: number | null
  uncertainEncounters: number
}
const pct = (n: number, d: number) => (d ? Math.round((1000 * n) / d) / 10 : null)
function quantile(xs: number[], q: number) {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))))]
}
export function summarise(results: RunResult[]): Summary[] {
  return conditions.map((c) => {
    const os = results.flatMap((r) => r.outcomes).filter((o) => o.condition === c && o.status !== 'not-eligible')
    const timely = os.filter((o) => o.status === 'timely')
    const confirmed = os.filter((o) => o.encounter.availableAt !== null && o.encounter.brakeAt !== null && o.encounter.availableAt <= o.encounter.brakeAt)
    const fa = results.flatMap((r) => r.falseAlerts).filter((f) => f.condition === c)
    return {
      condition: c,
      eligible: os.length,
      timely: timely.length,
      late: os.filter((o) => o.status === 'late').length,
      missed: os.filter((o) => o.status === 'missed').length,
      timelyPer100: pct(timely.length, os.length),
      confirmedBeforeBrake: confirmed.length,
      timelyGivenConfirmed: c === 'A' ? null : pct(confirmed.filter((o) => o.status === 'timely').length, confirmed.length),
      medianLeadS: quantile(timely.map((o) => o.leadS as number), 0.5),
      p10LeadS: quantile(timely.map((o) => o.leadS as number), 0.1),
      falseAlerts: fa.length,
      falsePer100: pct(fa.length, os.length),
      uncertainEncounters: os.filter((o) => o.uncertainS > 0).length,
    }
  })
}

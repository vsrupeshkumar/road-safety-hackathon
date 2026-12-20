import { centres, hazardDistance, km, lengthM, match, sector, startM, units } from './route.ts'

export const kinds = ['Pothole', 'Blind crossing', 'Loose gravel'] as const
export type Kind = (typeof kinds)[number]
export type Report = { m: number; kind: Kind; rider: number; at: number }
export type Hazard = {
  key: string
  m: number
  kind: Kind
  count: number
  confirmed: boolean
  last: number
}
const minute = 60000
const windowMs = 15 * minute
const warningMs = 60 * minute
// A vote can support a quorum at age 15 min. That proof expires 60 min later.
const retained = (a: Report, now: number) => now - a.at < windowMs + warningMs
const signature = (a: Report) => [a.kind, a.at, a.m, a.rider].join(':')
export function validReport(a: Report, now: number) {
  return (
    !!a &&
    Number.isInteger(a.rider) &&
    a.rider >= 1 &&
    a.rider <= 99 &&
    Number.isInteger(a.m) &&
    a.m >= 0 &&
    a.m <= lengthM &&
    kinds.includes(a.kind) &&
    Number.isSafeInteger(a.at) &&
    a.at <= now
  )
}
export const checkMs = 12000
export const keyOf = (r: Report) => `${r.kind}-${Math.floor(r.m / 50)}`
export function hazards(reports: Report[], now: number) {
  const groups = new Map<string, Report[]>()
  for (const r of reports) {
    if (!validReport(r, now) || !retained(r, now)) continue
    const id = keyOf(r)
    if (!groups.has(id)) groups.set(id, [])
    groups.get(id)?.push(r)
  }
  const result: Hazard[] = []
  for (const [key, items] of groups) {
    // Ties must resolve identically regardless of which offline file arrived first.
    items.sort((a, b) => a.at - b.at || a.m - b.m)
    const recent = new Map<number, Report>()
    function prune(t: number) {
      for (const [id, r] of recent) if (t - r.at > windowMs) recent.delete(id)
    }
    let proof: Report[] = []
    for (const r of items) {
      prune(r.at)
      // Reinsert to keep the latest evidence last, including repeat riders.
      recent.delete(r.rider)
      recent.set(r.rider, r)
      if (recent.size >= 3) proof = [...recent.values()]
    }
    prune(now)
    const confirmed = !!proof.length && now - proof[proof.length - 1].at < warningMs
    const votes = confirmed ? proof : [...recent.values()]
    if (votes.length)
      result.push({
        key,
        kind: items[0].kind,
        m: Math.round(votes.reduce((n, r) => n + r.m, 0) / votes.length),
        count: votes.length,
        confirmed,
        last: votes[votes.length - 1].at,
      })
  }
  return result.sort((a, b) => a.m - b.m || kinds.indexOf(a.kind) - kinds.indexOf(b.kind))
}

export type Signal = { before: number; speed: number; lean: number; g: number }
export function classify(s: Signal) {
  if (
    !s ||
    ![s.before, s.speed, s.lean, s.g].every(Number.isFinite) ||
    s.before < 0 ||
    s.speed < 0 ||
    s.g < 0 ||
    s.g > 30 ||
    Math.abs(s.lean) > 180
  )
    return 'invalid'
  if (s.before < 5) return 'parked'
  const down = Math.abs(s.lean) >= 60
  const shock = s.g >= 3
  if (s.speed <= 3 && down && (shock || s.before - s.speed >= 18)) return 'check'
  if (shock && !down && s.speed > 3) return 'bump'
  return 'moving'
}

// Illustrative reaction + constant-deceleration distance. safeSpeed() below inverts it for one gap.
export const reactionSeconds = 1.5
export const deceleration = (wet: boolean) => (wet ? 2.6 : 4.5)
export function stopping(kph: number, wet: boolean) {
  const v = kph / 3.6
  return Math.ceil(reactionSeconds * v + (v * v) / (2 * deceleration(wet)))
}

// Compare both approaches on one clock, with a constant-speed reaction phase.
// Retain fractional distance until the UI displays the conservative whole-metre stop.
export function brakeFrame(kph: number, wet: boolean, elapsed: number) {
  const speed = kph / 3.6
  const a = deceleration(wet)
  const duration = speed > 0 ? reactionSeconds + speed / a : 0
  const t = Math.max(0, Math.min(duration, elapsed))
  const braking = Math.max(0, t - reactionSeconds)
  return {
    duration,
    metres: speed * t - (a * braking * braking) / 2,
    kph: t >= duration ? 0 : (speed - a * braking) * 3.6,
    phase: t >= duration ? 'Stopped' : braking > 0 ? 'Braking' : 'Reacting',
  }
}
export function pressureForecast(psi: number[], remaining: number) {
  // Samples are 100 m apart. Reject isolated sensor spikes.
  if (psi.length < 3 || psi.some((v) => !Number.isFinite(v) || v < 5 || v > 60)) return null
  const delta = psi.slice(1).map((v, i) => psi[i] - v)
  const avg = (psi[0] - psi[psi.length - 1]) / delta.length
  if (delta.some((d) => Math.abs(d - avg) > 0.75)) return null
  const distance =
    psi[psi.length - 1] <= 25
      ? 0
      : avg > 0.01
        ? Math.ceil(((psi[psi.length - 1] - 25) * 100) / avg)
        : Infinity
  return { distance, risk: distance <= remaining, psi: psi[psi.length - 1] }
}
export type Category = 'Ride' | 'Hazard' | 'Response' | 'System'
export type Log = { title: string; detail: string; at: number; category: Category }
export type Packet = { id: string; m: number; at: number; g: number; lean: number }
export type Case = { packet: Packet; received: boolean }
export type Ride = {
  m: number
  speed: number
  cruise?: number
  playing: boolean
  rate: number
  wet: boolean
  leakAt: number | null
  reports: Report[]
  logs: Log[]
  check: Packet | null
  cases: Case[]
  active: string | null
  offline: boolean
}
export function initial(now: number): Ride {
  const reports: Report[] = []
  const seed = (m: number, kind: Kind, count: number, age: number) => {
    for (let i = 0; i < count; i++)
      reports.push({ m, kind, rider: 12 + i, at: now - (age + i * 68) * 1000 })
  }
  seed(startM + 520, 'Pothole', 4, 18)
  seed(4870, 'Blind crossing', 3, 97)
  seed(1330, 'Loose gravel', 3, 260)
  seed(5950, 'Pothole', 2, 86)
  return {
    m: startM,
    speed: 48,
    playing: false,
    rate: 1,
    wet: false,
    leakAt: null,
    reports,
    check: null,
    cases: [],
    active: null,
    offline: false,
    logs: [
      {
        title: 'Pothole confirmed',
        detail: '4 riders · 520 m ahead',
        at: now - 18000,
        category: 'Hazard',
      },
      {
        title: 'Road bump dismissed',
        detail: '3.2 g impact · Rider stayed upright',
        at: now - 51000,
        category: 'Response',
      },
      {
        title: 'Crossing confirmed',
        detail: '3 riders · Acharya Vihar',
        at: now - 97000,
        category: 'Hazard',
      },
      {
        title: 'Ride started',
        detail: 'Baramunda to Vani Vihar · NH 16',
        at: now - 222000,
        category: 'Ride',
      },
    ],
  }
}
export function brakingAt(speed: number, wet: boolean, gap: number) {
  const stop = stopping(speed, wet)
  const reserve = Math.floor(gap) - stop
  const timeLeft = speed > 0 ? ((gap - stop) * 3.6) / speed : Infinity
  return { stop, reserve, timeLeft, reaction: Math.round((speed / 3.6) * reactionSeconds) }
}
// Highest whole km/h at which the rider can still stop inside the gap, or 0 when none can.
export function safeSpeed(wet: boolean, gap: number) {
  let kph = 120
  while (kph > 0 && stopping(kph, wet) > Math.floor(gap)) kph--
  return kph
}
export type Advice =
  | { kind: 'clear' }
  | { kind: 'stopped'; gap: number }
  | { kind: 'continue'; gap: number; reserve: number }
  | { kind: 'slow'; gap: number; to: number; shortfall: number }
// The cheapest action that keeps the stopping reserve non-negative: do nothing, else slow down.
export function advise(speed: number, wet: boolean, gap: number | null): Advice {
  if (gap === null || !Number.isFinite(gap)) return { kind: 'clear' }
  if (speed <= 0) return { kind: 'stopped', gap: Math.floor(gap) }
  const { reserve } = brakingAt(speed, wet, gap)
  if (reserve >= 0) return { kind: 'continue', gap: Math.floor(gap), reserve }
  return { kind: 'slow', gap: Math.floor(gap), to: safeSpeed(wet, gap), shortfall: -reserve }
}
const leakSamples = [32, 31.4, 30.8]
// Project once from the original sample. Rounding a new distance on every tick
// could move the threshold past the destination as the replay advances.
const leakDistance = pressureForecast(leakSamples, lengthM)?.distance ?? Infinity
function inspectionPoint(r: Ride) {
  return r.leakAt === null ? Infinity : r.leakAt + leakDistance
}
export function seekBounds(r: Ride) {
  return { start: r.leakAt ?? 0, end: Math.min(lengthM, inspectionPoint(r)) }
}
// Only the replay slider uses integer metres. The timer, alert and log all
// cross the five-second threshold at the same fractional route position.
function warningAt(h: Hazard, speed: number, stop: number) {
  return h.m - stop - (5 * speed) / 3.6
}
export function approachPoint(r: Ride, h: Hazard) {
  const speed = r.speed || r.cruise || 48
  return Math.max(0, Math.ceil(warningAt(h, speed, stopping(speed, r.wet))))
}
export function forecast(r: Ride, now: number) {
  const ahead = hazards(r.reports, now).filter((h) => h.confirmed && h.m > Math.round(r.m))
  const stop = stopping(r.speed, r.wet)
  const travelled = r.leakAt === null ? 0 : Math.max(0, r.m - r.leakAt)
  const psi =
    r.leakAt === null ? [32, 32, 32] : leakSamples.map((v) => Math.max(5, v - travelled * 0.006))
  const point = inspectionPoint(r)
  const tyre = {
    distance: Math.max(0, Math.ceil(point - r.m)),
    risk: point <= lengthM,
    psi: psi[psi.length - 1],
  }
  return {
    ahead,
    stop,
    tyre,
    psi,
    urgent: !!ahead.length && r.speed > 0 && r.m >= warningAt(ahead[0], r.speed, stop),
    margin: ahead.length ? Math.floor(ahead[0].m - r.m) - stop : null,
  }
}
export function response(p: Packet) {
  return { unit: match(p.m, units), centre: match(p.m, centres, 2) }
}
export type Action =
  | {
      type:
        | 'play'
        | 'rate'
        | 'rewind'
        | 'offline'
        | 'ok'
        | 'close'
        | 'leak'
        | 'surface'
        | 'slow'
        | 'stop'
        | 'resume'
    }
  | { type: 'seek'; m: number }
  | { type: 'reduce'; speed: number }
  | { type: 'tick'; seconds: number }
  | { type: 'shock'; signal: Signal; id: string }
  | { type: 'report'; report: Report }
  | { type: 'resolve'; key: string }
  | { type: 'ack'; id: string }
  | { type: 'merge'; source: string }
export function step(state: Ride, action: Action, now: number): Ride {
  let r = state
  function log(category: Category, title: string, detail: string) {
    r = { ...r, logs: [{ category, title, detail, at: now }, ...r.logs].slice(0, 200) }
  }
  function finish(m: number, cruise: number) {
    if (m === inspectionPoint(r))
      log('Ride', 'Tyre threshold reached', 'Replay stopped · 25 psi model limit')
    else log('Ride', 'Ride complete', `Vani Vihar · ${km(lengthM)}`)
    return { ...r, playing: false, m, speed: 0, cruise }
  }
  // Wall time stays independent of replay speed, pause, reload and playback position.
  if (r.check && now >= r.check.at + checkMs) {
    const p = r.check
    r = { ...r, check: null, active: p.id, cases: [{ packet: p, received: false }, ...r.cases] }
    log('Response', 'Handoff created', 'No reply in 12 s · Drill queued')
  }
  if (action.type === 'offline') {
    r = { ...r, offline: !r.offline }
    log(
      'System',
      r.offline ? 'Offline mode enabled' : 'Offline mode disabled',
      r.offline ? 'Demo sync paused' : 'Sync permitted when connected',
    )
    return r
  }
  if (action.type === 'ack') {
    if (!r.cases.some((c) => c.packet.id === action.id && !c.received)) return r
    r = {
      ...r,
      cases: r.cases.map((c) => (c.packet.id === action.id ? { ...c, received: true } : c)),
    }
    log('System', 'Demo server acknowledged handoff', action.id.slice(0, 8))
    return r
  }
  if (r.check || r.active) {
    if (action.type === 'ok' && r.check) {
      r = { ...r, check: null }
      log('Response', 'Rider confirmed OK', 'Handoff cancelled · Replay paused')
    }
    if (action.type === 'close' && r.active) r = { ...r, active: null }
    return r
  }
  switch (action.type) {
    case 'rewind': {
      // Old offline cases may be acknowledged after newer cases. Keep event order.
      let receipts = 0
      const cases = r.cases
        .slice()
        .sort((a, b) => b.packet.at - a.packet.at)
        .filter((c) => !c.received || ++receipts <= 20)
      return { ...initial(now), offline: r.offline, cases }
    }
    case 'rate':
      return { ...r, rate: r.rate === 1 ? 4 : r.rate === 4 ? 8 : 1 }
    case 'play':
      return r.speed === 0 ? r : { ...r, playing: !r.playing }
    case 'seek': {
      if (!Number.isFinite(action.m) || (!r.speed && r.m < lengthM)) return r
      const { start, end } = seekBounds(r)
      const m = Math.max(start, Math.min(end, Math.round(action.m)))
      const cruise = r.speed || r.cruise || 48
      if (m === end) return r.speed ? finish(m, cruise) : r
      return { ...r, m, cruise, speed: cruise, playing: false }
    }
    case 'tick': {
      if (!r.playing || !Number.isFinite(action.seconds) || action.seconds <= 0) return r
      const { ahead, stop } = forecast(r, now)
      const limit = seekBounds(r).end
      const end = Math.min(limit, r.m + (action.seconds * r.rate * r.speed) / 3.6)
      for (const h of ahead) {
        const alertAt = warningAt(h, r.speed, stop)
        if (r.m < alertAt && end >= alertAt)
          log(
            'Hazard',
            `${h.kind} approaching`,
            `5 s until modelled braking point · ${sector(h.m)}`,
          )
        if (h.m <= Math.round(end))
          log('Hazard', `${h.kind} passed`, `${sector(h.m)} · ${r.speed} km/h`)
      }
      if (end === limit) return finish(end, r.speed)
      return { ...r, m: end }
    }
    case 'surface':
      return { ...r, wet: !r.wet }
    case 'slow':
    case 'reduce': {
      const speed = action.type === 'reduce' ? action.speed : 30
      if (!Number.isInteger(speed) || speed < 15 || speed >= r.speed) return r
      const saved = stopping(r.speed, r.wet) - stopping(speed, r.wet)
      r = { ...r, speed }
      log('Ride', `Speed reduced to ${speed} km/h`, `${saved} m less stopping distance in model`)
      break
    }
    case 'stop':
      if (r.leakAt === null || !r.speed) return r
      log('Ride', 'Trip held for tyre inspection', 'Simulated stop · No workshop contacted')
      return { ...r, playing: false, speed: 0 }
    case 'resume':
      if (r.m === lengthM || r.leakAt === null || r.speed) return r
      log('Ride', 'Inspection complete', 'Tyre reset to 32 psi · Replay ready')
      return { ...r, speed: 30, leakAt: null }
    case 'leak':
      if (r.speed === 0 || r.leakAt !== null) return r
      r = { ...r, leakAt: r.m }
      log('Ride', 'Tyre pressure falling', '0.6 psi lost per 100 m · Inspect before continuing')
      break
    case 'shock': {
      const s = action.signal
      const kind = classify(s)
      if (kind === 'invalid') return r
      if (kind === 'check') {
        if (r.cases.some((c) => c.packet.id === action.id)) return r
        r = {
          ...r,
          check: { id: action.id, at: now, m: Math.round(r.m), g: s.g, lean: s.lean },
          playing: false,
        }
        log('Response', 'Possible crash', `${s.g} g · ${s.lean}° lean · Rider check started`)
      } else if (kind === 'bump') {
        log('Response', 'Road bump dismissed', `${s.g} g impact · Rider stayed upright`)
        return step(
          r,
          { type: 'report', report: { at: now, rider: 7, kind: 'Pothole', m: Math.round(r.m) } },
          now,
        )
      } else
        log(
          'Response',
          kind === 'parked' ? 'Parked drop dismissed' : 'Motion continued',
          'No rider check needed',
        )
      break
    }
    case 'resolve': {
      const found = hazards(r.reports, now).find((h) => h.key === action.key)
      if (!found) return r
      r = { ...r, reports: r.reports.filter((report) => keyOf(report) !== action.key) }
      log('Hazard', `${found.kind} cleared`, `${sector(found.m)} · Reviewed locally`)
      break
    }
    case 'merge': {
      try {
        const { result, added } = mergePack(r.reports, action.source, now)
        r = { ...r, reports: result }
        log(
          'System',
          'Offline reports merged',
          `${added} new · Expired and duplicate evidence skipped`,
        )
      } catch {
        log('System', 'Import rejected', 'Invalid report file or too many reports')
      }
      break
    }
    case 'report': {
      const a = action.report
      if (!validReport(a, now) || !retained(a, now)) return r
      const reports = r.reports.filter((p) => retained(p, now))
      const id = signature(a)
      if (reports.some((p) => signature(p) === id)) return r
      reports.push(a)
      const h = hazards(reports, now).find((v) => v.key === keyOf(a))
      if (!h) return r
      if (reports.length > 1000) {
        log('System', 'Report limit reached', 'Clear old hazards and try again')
        return r
      }
      r = { ...r, reports }
      log(
        'Hazard',
        a.kind + (h.confirmed ? ' confirmed' : ' reported'),
        `${h.count} distinct rider${h.count === 1 ? '' : 's'} · ${h.m > Math.round(r.m) ? `${hazardDistance(h.m - r.m)} ahead` : sector(h.m)}`,
      )
      break
    }
  }
  return r
}

export const corridorId = 'roadrelay/nh16/baramunda-vani-vihar/1'
export function pack(reports: Report[], now: number) {
  return JSON.stringify({
    corridor: corridorId,
    simulation: true,
    reports: reports.filter((a) => retained(a, now)),
  })
}
export function mergePack(existing: Report[], source: string, now: number) {
  const input = JSON.parse(source)
  if (
    input?.corridor !== corridorId ||
    input.simulation !== true ||
    !Array.isArray(input.reports) ||
    input.reports.length > 1000
  )
    throw Error('Invalid corridor or report count')
  const result = existing.filter((a) => retained(a, now))
  const seen = new Set(result.map(signature))
  let added = 0
  for (const a of input.reports) {
    if (
      !a ||
      typeof a !== 'object' ||
      Object.keys(a).sort().join(',') !== 'at,kind,m,rider' ||
      !validReport(a, now)
    )
      throw Error('Invalid report')
    if (!retained(a, now) || seen.has(signature(a))) continue
    result.push(a)
    seen.add(signature(a))
    added++
  }
  if (result.length > 1000) throw Error('Too many reports')
  return { result, added }
}

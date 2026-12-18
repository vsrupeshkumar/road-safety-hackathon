import { initial, step, validReport, seekBounds, type Case, type Ride } from './engine.ts'
import { validDrill } from './drill.mjs'
import { lengthM } from './route.ts'

export const storageKey = 'roadrelay:ride:1'
const cruiseSpeed = (v?: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 15 && v <= 48

// Browser data can survive upgrades or be partially written by older clients.
// Recover each collection independently, especially unacknowledged handoffs.
export function recoverRide(raw: string | null, now: number) {
  const fresh = initial(now)
  if (raw === null) return { ride: fresh, repaired: false }
  let v: Partial<Ride>
  try {
    v = JSON.parse(raw)
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw Error('Invalid ride')
  } catch {
    return { ride: fresh, repaired: true }
  }
  const m = typeof v.m === 'number' && v.m >= 0 && v.m <= lengthM ? v.m : fresh.m
  const leakAt = typeof v.leakAt === 'number' && v.leakAt >= 0 && v.leakAt <= m ? v.leakAt : null
  const reports = Array.isArray(v.reports)
    ? v.reports
        .filter((a) => validReport(a, now) && a.at > 0)
        .slice(-1000)
        .map(({ kind, m, rider, at }) => ({ kind, m, rider, at }))
    : []
  const logs = Array.isArray(v.logs)
    ? v.logs
        .filter(
          (l) =>
            l &&
            ['Ride', 'Hazard', 'Response', 'System'].includes(l.category) &&
            typeof l.detail === 'string' &&
            typeof l.title === 'string' &&
            Number.isSafeInteger(l.at) &&
            l.at > 0 &&
            l.at <= now + 60000,
        )
        .slice(0, 200)
        .map(({ title, detail, at, category }) => ({ title, detail, at, category }))
    : []
  const byId = new Map<string, Case>()
  if (Array.isArray(v.cases)) {
    for (const candidate of v.cases) {
      const packet = candidate?.packet
      if (!validDrill(packet, lengthM, now)) continue
      const existing = byId.get(packet.id)
      if (existing && (!existing.received || candidate.received)) continue
      byId.set(packet.id, { packet, received: candidate.received === true })
    }
  }
  const check =
    v.check && validDrill(v.check, lengthM, now) && !byId.has(v.check.id) ? v.check : null
  const active = !check && v.active && byId.has(v.active) ? v.active : null
  const ride: Ride = {
    m,
    leakAt,
    rate: v.rate === 4 || v.rate === 8 ? v.rate : 1,
    speed: cruiseSpeed(v.speed) ? v.speed : v.speed === 0 && leakAt !== null ? 0 : fresh.speed,
    cruise: cruiseSpeed(v.cruise) ? v.cruise : undefined,
    playing: false,
    wet: v.wet === true,
    offline: v.offline === true,
    cases: [...byId.values()],
    check,
    active,
    reports,
    logs,
  }
  const { end } = seekBounds(ride)
  if (m >= end) {
    ride.m = end
    ride.speed = 0
  }
  const repaired =
    ride.m !== v.m ||
    ride.speed !== v.speed ||
    ride.rate !== v.rate ||
    ride.leakAt !== v.leakAt ||
    ride.active !== v.active ||
    ride.check !== v.check ||
    ride.logs.length !== v.logs?.length ||
    reports.length !== v.reports?.length ||
    byId.size !== v.cases?.length
  return { ride: step(ride, { type: 'tick', seconds: 0 }, now), repaired }
}

import { corridorId, type Hazard, type Kind } from './engine.ts'
import { coordinates, position, sector } from './route.ts'

// A transparent starting point, not a validated crash model. Every factor is
// shown next to the score so an engineer can disagree with it.
export const severity: Record<Kind, number> = {
  'Blind crossing': 4, // pedestrians as well as riders
  Pothole: 3,
  'Loose gravel': 2,
}
export type Conditions = { night: boolean; wet: boolean }
export const nightFactor = 1.5
export const wetFactor = 1.4
export const exposureCap = 6
export type Band = 'High' | 'Medium' | 'Low'
export type Ranked = {
  hazard: Hazard
  score: number
  band: Band
  parts: { severity: number; exposure: number; conditions: number }
  agency: string
  basis: string
}

export const istHour = (now: number) => new Date(now + 5.5 * 3600000).getUTCHours()
export const isNight = (now: number) => istHour(now) >= 18 || istHour(now) < 6

export function bandOf(score: number): Band {
  return score >= 6 ? 'High' : score >= 3 ? 'Medium' : 'Low'
}
// Illustrative service times. Real ones come from the road owner's own rules.
export const dueDays: Record<Band, number> = { High: 7, Medium: 14, Low: 30 }

// The whole pilot is one national highway. A real deployment needs the road
// owner for each stretch from the highway authority, so this is labelled as an
// assumption wherever it appears.
export function agencyFor() {
  return {
    agency: 'NHAI project office',
    basis: 'NH 16 is a national highway. Confirm the owner of this stretch before sending.',
  }
}

export function rank(spots: Hazard[], c: Conditions): Ranked[] {
  return spots
    .filter((h) => h.confirmed)
    .map((hazard) => {
      const parts = {
        severity: severity[hazard.kind],
        exposure: Math.min(hazard.count, exposureCap) / 3,
        conditions: (c.night ? nightFactor : 1) * (c.wet ? wetFactor : 1),
      }
      const score = Math.round(parts.severity * parts.exposure * parts.conditions * 10) / 10
      return { hazard, score, band: bandOf(score), parts, ...agencyFor() }
    })
    .sort((a, b) => b.score - a.score || a.hazard.m - b.hazard.m)
}

export const latLon = (m: number) => coordinates(position(m).point).split(', ').map(Number)

export function mapsLink(m: number) {
  const [lat, lon] = latLon(m)
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=18/${lat}/${lon}`
}

// An open feed for a city's own systems. It carries the same warning as the app,
// so it says plainly that the source is a simulation until real riders feed it.
export function geojson(items: Ranked[], now: number, status: (key: string) => string) {
  return {
    type: 'FeatureCollection',
    properties: {
      corridor: corridorId,
      generated: new Date(now).toISOString(),
      source: 'RoadRelay simulation. Hazards are fictional demo data.',
      scoring: 'severity x exposure x conditions. Starting point, not validated against crashes.',
    },
    features: items.map((x) => {
      const [lat, lon] = latLon(x.hazard.m)
      return {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [lon, lat] },
        properties: {
          id: x.hazard.key,
          kind: x.hazard.kind,
          status: status(x.hazard.key),
          riders: x.hazard.count,
          danger: x.score,
          band: x.band,
          area: sector(x.hazard.m),
          metres_from_start: x.hazard.m,
          agency: x.agency,
          last_report: new Date(x.hazard.last).toISOString(),
        },
      }
    }),
  }
}

const cell = (v: string | number) => {
  // Cells that start with a formula character are quoted so a spreadsheet never runs them.
  const text = String(v)
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return /[",\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}
export const csvHeader = [
  'id',
  'kind',
  'status',
  'riders',
  'danger',
  'band',
  'area',
  'lat',
  'lon',
  'agency',
  'last_report',
]
export function csv(items: Ranked[], status: (key: string) => string) {
  const rows = items.map((x) => {
    const [lat, lon] = latLon(x.hazard.m)
    return [
      x.hazard.key,
      x.hazard.kind,
      status(x.hazard.key),
      x.hazard.count,
      x.score,
      x.band,
      sector(x.hazard.m),
      lat,
      lon,
      x.agency,
      new Date(x.hazard.last).toISOString(),
    ]
      .map(cell)
      .join(',')
  })
  return `${[csvHeader.join(','), ...rows].join('\n')}\n`
}

// A message a person reads and sends themselves. Nothing is posted automatically.
export function cityMessage(x: Ranked) {
  const [lat, lon] = latLon(x.hazard.m)
  return (
    `Road hazard on NH 16 near ${sector(x.hazard.m)}: ${x.hazard.kind.toLowerCase()} ` +
    `confirmed by ${x.hazard.count} riders. Danger to riders: ${x.band} (${x.score}). ` +
    `Location ${lat}, ${lon}. ${mapsLink(x.hazard.m)} ` +
    `Reported through RoadRelay, a prototype with simulated data.`
  )
}

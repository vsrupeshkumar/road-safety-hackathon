import { advise, type Hazard, type Log, type Ride } from './engine.ts'
import type { Language } from './preferences.ts'
import { riderText } from './preferences.ts'
import { sector } from './route.ts'

// Spoken calls at these distances (metres) before a confirmed hazard, once each.
export const callPoints = [400, 200, 100] as const

type Kind = 'Pothole' | 'Blind crossing' | 'Loose gravel'

export function alertPhrase(lang: Language, kind: Kind, gap: number, slowTo: number | null) {
  const hazard = riderText[lang][kind]
  const m = Math.max(0, Math.floor(gap))
  const slow = slowTo === null || slowTo <= 0 ? '' : slowTo
  if (lang === 'hi')
    return `${hazard}, ${m} मीटर। ${slow ? `गति ${slow} किलोमीटर प्रति घंटा करें।` : ''}`.trim()
  if (lang === 'or')
    return `${hazard}, ${m} ମିଟର। ${slow ? `ବେଗ ${slow} କିଲୋମିଟର ପ୍ରତି ଘଣ୍ଟା କରନ୍ତୁ।` : ''}`.trim()
  if (lang === 'ta')
    return `${hazard}, ${m} மீட்டர். ${slow ? `வேகத்தை மணிக்கு ${slow} கிலோமீட்டராகக் குறைக்கவும்.` : ''}`.trim()
  return `${hazard}, ${m} metres. ${slow ? `Slow to ${slow} kilometres per hour.` : ''}`.trim()
}

// The nearest call point the rider has just reached and not yet heard for this hazard.
export function dueCall(spoken: ReadonlySet<string>, key: string, gap: number) {
  const reached = callPoints.filter((p) => gap <= p && !spoken.has(`${key}@${p}`))
  if (!reached.length) return null
  return Math.min(...reached)
}

export function voiceLine(r: Ride, next: Hazard | undefined, lang: Language) {
  if (!next) return null
  const gap = next.m - r.m
  const a = advise(r.speed, r.wet, gap)
  return alertPhrase(lang, next.kind as Kind, gap, a.kind === 'slow' ? a.to : null)
}

// Illustrative score from the ride log. Not validated, not for insurance.
export function tripScore(logs: readonly Log[]) {
  const passes = logs
    .filter((l) => l.title.endsWith(' passed'))
    .map((l) => {
      const speed = Number(/(\d+) km\/h/.exec(l.detail)?.[1])
      return { title: l.title.replace(' passed', ''), speed: Number.isFinite(speed) ? speed : null }
    })
    .filter((p): p is { title: string; speed: number } => p.speed !== null)
  const items = passes.map((p) => ({
    ...p,
    penalty: Math.min(20, Math.max(0, (p.speed - 30) / 2)),
  }))
  const lost = items.reduce((a, i) => a + i.penalty, 0)
  return { score: Math.max(0, Math.round(100 - lost)), items }
}

export function evidencePack(r: Ride, spots: readonly Hazard[], now: number, lang: Language) {
  return {
    format: 'roadrelay-evidence/1',
    kind: 'Simulation',
    createdAt: new Date(now).toISOString(),
    language: lang,
    ride: {
      corridor: 'NH 16 Baramunda to Vani Vihar',
      metre: Math.round(r.m),
      sector: sector(r.m),
      speedKph: r.speed,
      road: r.wet ? 'wet' : 'dry',
      offline: r.offline,
    },
    hazardsConfirmed: spots
      .filter((h) => h.confirmed)
      .map((h) => ({ kind: h.kind, metre: h.m, riders: h.count })),
    handoffs: r.cases.map((c) => ({
      id: c.packet.id,
      metre: Math.round(c.packet.m),
      impactG: c.packet.g,
      received: c.received,
    })),
    recentEvents: r.logs
      .slice(0, 12)
      .map((l) => ({ at: new Date(l.at).toISOString(), title: l.title, detail: l.detail })),
    note: 'Simulated telemetry. The digest shows the file was not edited after export. It does not prove the events happened.',
  }
}

export async function digest(text: string) {
  const bytes = new TextEncoder().encode(text)
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

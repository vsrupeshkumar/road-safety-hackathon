import type { Entry } from './account.ts'
import type { CaseRec } from './cases.ts'

// Builds the entries the account page stores. Pure, so they can be tested without a browser.
// The server checks the same shapes again and refuses anything else.
const slug = (text: string) => text.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '')
export const newId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`.slice(0, 64)

export const tripEntry = (score: number, passed: number, now: number): Entry => ({
  id: newId('trip'),
  kind: 'trip',
  at: now,
  title: `Trip score ${score}/100`,
  body: { score, passed },
})

// Only the digest and size go up. The pack itself stays with the rider, who downloads it.
export const evidenceEntry = (digest: string, bytes: number, now: number): Entry => ({
  id: newId('evidence'),
  kind: 'evidence',
  at: now,
  title: `Evidence pack ${digest.slice(0, 8)}`,
  body: { digest, bytes },
})

// The id comes from the case and its latest change, so saving the same state twice is one entry.
export function caseEntry(rec: CaseRec, now: number): Entry {
  const at = rec.history.at(-1)?.at ?? now
  const kind = (rec.info?.kind ?? rec.key.split('-')[0]).slice(0, 40)
  return {
    id: `case-${slug(rec.key)}-${slug(rec.status)}-${Math.floor(at / 1000)}`.slice(0, 64),
    kind: 'case',
    at,
    title: `${kind} · ${rec.status}`,
    body: { key: rec.key.slice(0, 80), status: rec.status, kind },
  }
}

export const procedureEntry = (
  procedure: string,
  title: string,
  steps: number,
  done: number,
  now: number,
): Entry => ({
  id: newId('procedure'),
  kind: 'procedure',
  at: now,
  title: `${title}: ${done} of ${steps} steps`,
  body: { procedure, steps, done },
})

export function summary(entry: Entry) {
  const b = entry.body as Record<string, string | number>
  if (entry.kind === 'trip') return `${b.passed} hazards passed`
  if (entry.kind === 'evidence')
    return `Digest ${String(b.digest).slice(0, 12)}… · ${Number(b.bytes).toLocaleString('en-IN')} bytes`
  if (entry.kind === 'case') return `${b.kind} case now ${String(b.status).toLowerCase()}`
  return `${b.done} of ${b.steps} steps checked`
}

export const kindLabel = {
  trip: 'Trip',
  evidence: 'Evidence',
  case: 'Case',
  procedure: 'Procedure',
} as const

// A diary a rider would actually send to a friend or keep. No ids, digests or file names.
export function diaryText(entries: Entry[], name: string, now: number) {
  const trips = entries.filter((e) => e.kind === 'trip')
  const scores = trips.map((e) => Number((e.body as { score?: number }).score ?? 0))
  const cases = entries.filter((e) => e.kind === 'case')
  const reviews = entries.filter((e) => e.kind === 'procedure')
  const first = name.split(' ')[0] || 'My'
  const lines = [
    `${first}'s ride diary on RoadRelay, ${new Date(now).toLocaleDateString('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' })}`,
  ]
  if (trips.length)
    lines.push(
      `${trips.length} ${trips.length === 1 ? 'trip' : 'trips'} saved. Best score ${Math.max(...scores)}, latest ${scores[0]}.`,
    )
  if (cases.length)
    lines.push(`${cases.length} road ${cases.length === 1 ? 'hazard' : 'hazards'} followed up.`)
  if (reviews.length)
    lines.push(
      `Read the emergency steps ${reviews.length} ${reviews.length === 1 ? 'time' : 'times'}.`,
    )
  if (lines.length === 1) lines.push('Nothing saved yet.')
  return lines.join('\n')
}

// A readable version of an evidence pack for a rider to send to an insurer or the police.
export function evidenceText(digest: string, events: number, now: number) {
  return `Ride record from RoadRelay, ${new Date(now).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })}. ${events} ride events kept. Reference ${digest.slice(0, 8)}. The full file is on my phone and can be shown on request. If it is edited later the reference changes.`
}

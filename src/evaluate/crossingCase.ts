// Minimal stand-in with the agreed signature. The full parser replaces this file at merge.
import { isReview } from '../crossing.ts'
import { caseSchema, type CrossingCase } from './crossing.ts'

export type ParsedCase = { ok: true; case: CrossingCase } | { ok: false; reason: string; detail?: string }

export function parseCase(text: string): ParsedCase {
  if (text.length > 512 * 1024) return { ok: false, reason: 'too-large' }
  let c: CrossingCase | null
  try {
    c = JSON.parse(text)
  } catch {
    return { ok: false, reason: 'not-json' }
  }
  if (typeof c !== 'object' || c === null || c.schema !== caseSchema) return { ok: false, reason: 'schema' }
  const { inputs, truth } = c
  if (!Number.isSafeInteger(c.epochMs) || !inputs || !Array.isArray(truth?.hazards)) return { ok: false, reason: 'bad-case' }
  if (!Array.isArray(inputs.reports) || !Array.isArray(inputs.sites) || !Array.isArray(inputs.rider?.noiseM))
    return { ok: false, reason: 'bad-case' }
  if (!inputs.sites.every(isReview)) return { ok: false, reason: 'invalid-review' }
  if (c.expected && !Array.isArray(c.expected.steps)) return { ok: false, reason: 'bad-expectation' }
  return { ok: true, case: c }
}

export const exportCase = (c: CrossingCase) => JSON.stringify(c, null, 1)

// Reading and writing Crossing Check case files (roadrelay.crossing-case/1). Used by the
// CLI and by the browser, so there are no Node imports here.
//
// A case has two parts. The inputs are replayed. The expected block is only compared with
// what the replay gives and is never trusted. Every field is checked by name, so an export
// can only hold the synthetic fields listed below and nothing from the live app.
import { kinds } from '../engine.ts'
import { pollMs, type ReportPlan, type RiderPlan, type TruthHazard } from '../effectiveness.ts'
import { lengthM } from '../route.ts'
import { reviewErrors, reviewLimits, type SiteReview } from '../crossing.ts'
import { caseSchema, expectation, replay, type CaseExpectation, type CrossingCase, type Step } from './crossing.ts'

export const caseLimits = {
  maxBytes: 512 * 1024,
  /** A constant-speed run lasts 150 s. A recorded trace may be longer, up to this. */
  maxTraceMs: 30 * 60 * 1000,
  maxTracePoints: 4000,
  maxNoise: 2000,
  maxReports: 100,
  maxHazards: 50,
  maxOutages: 50,
  maxSites: reviewLimits.maxSites,
  /** Scenario times count from the start of one synthetic morning. */
  maxScenarioMs: 24 * 60 * 60 * 1000,
  maxClockShiftMs: 400 * 24 * 60 * 60 * 1000,
  maxKph: 200,
  /** Far coarser than the 50 m gate, so bad fixes can be tested. */
  maxAccuracyM: 1000,
  maxSteps: 2000,
} as const

export type CaseRefusal =
  | 'too-large' | 'not-json' | 'wrong-schema' | 'unknown-field' | 'bad-field' | 'invalid-review' | 'bad-expected'
export type ParsedCase = { ok: true; case: CrossingCase } | { ok: false; reason: CaseRefusal; detail: string }

class Refused extends Error {
  reason: CaseRefusal
  constructor(reason: CaseRefusal, detail: string) {
    super(detail)
    this.reason = reason
  }
}
type Check<T> = (value: unknown, path: string) => T
const bad = (path: string, need: string): never => {
  throw new Refused(path.startsWith('expected') ? 'bad-expected' : 'bad-field', `${path}: must be ${need}`)
}

const bool: Check<boolean> = (x, path) => (typeof x === 'boolean' ? x : bad(path, 'true or false'))
const number = (min: number, max: number): Check<number> => (x, path) =>
  typeof x === 'number' && x >= min && x <= max ? x : bad(path, `a number from ${min} to ${max}`)
const whole = (min: number, max: number): Check<number> => (x, path) =>
  Number.isSafeInteger(x) && (x as number) >= min && (x as number) <= max ? (x as number) : bad(path, `a whole number from ${min} to ${max}`)
const text = (max: number, pattern?: RegExp): Check<string> => (x, path) =>
  typeof x === 'string' && x.length > 0 && x.length <= max && (!pattern || pattern.test(x)) ? x : bad(path, `text of 1 to ${max} allowed characters`)
const oneOf = <T,>(...values: T[]): Check<T> => (x, path) =>
  values.includes(x as T) ? (x as T) : bad(path, `one of ${values.map((v) => JSON.stringify(v)).join(', ')}`)
const orNull = <T,>(check: Check<T>): Check<T | null> => (x, path) => (x === null ? null : check(x, path))
const list = <T,>(check: Check<T>, min: number, max: number): Check<T[]> => (x, path) =>
  Array.isArray(x) && x.length >= min && x.length <= max
    ? x.map((v, i) => check(v, `${path}[${i}]`))
    : bad(path, `a list of ${min} to ${max} items`)
const optional = <T,>(check: Check<T>): Check<T | undefined> => (x, path) => (x === undefined ? undefined : check(x, path))
/** Every key must be known. A missing key fails its own check, unless it is optional. */
const shape = <T extends object>(fields: { [K in keyof T]-?: Check<T[K]> }): Check<T> => (x, path) => {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return bad(path || 'case', 'an object')
  const extra = Object.keys(x).find((k) => !Object.hasOwn(fields, k))
  const at = (k: string) => (path ? `${path}.${k}` : k)
  if (extra !== undefined) throw new Refused(path.startsWith('expected') ? 'bad-expected' : 'unknown-field', `${at(extra.slice(0, 40).replace(/[^\w-]/g, '?'))}: unknown field`)
  const out: Record<string, unknown> = {}
  for (const k of Object.keys(fields) as (keyof T & string)[]) {
    const value = fields[k]((x as Record<string, unknown>)[k], at(k))
    if (value !== undefined) out[k] = value
  }
  return out as T
}

const time = whole(0, caseLimits.maxScenarioMs)
const metres = number(0, lengthM)
const name = text(60, /^[\p{L}\p{N}][\p{L}\p{N} .,'’()·+-]*$/u)
const review: Check<SiteReview> = (x, path) => {
  const errors = reviewErrors(x)
  if (errors.length) throw new Refused('invalid-review', `${path}: ${errors.join(', ')}`)
  return x as SiteReview
}
const hazard = shape<TruthHazard>({ id: name, kind: oneOf(...kinds), m: metres, onset: time })
const report = shape<ReportPlan>({
  profile: name,
  hazard: orNull(name),
  kind: optional(oneOf(...kinds)),
  observedAt: time,
  errorM: number(-lengthM, lengthM),
  online: bool,
  reconnectAt: orNull(time),
  peer: orNull(shape<NonNullable<ReportPlan['peer']>>({ availableAt: time, handlingMs: time, online: bool })),
  uploadMs: time,
})
const pair = (first: Check<number>, second: Check<number>): Check<[number, number]> => (x, path) =>
  Array.isArray(x) && x.length === 2 ? [first(x[0], `${path}[0]`), second(x[1], `${path}[1]`)] : bad(path, 'a pair of numbers')
const rider = shape<RiderPlan>({
  id: name,
  startM: metres,
  dir: oneOf<1 | -1>(1, -1),
  startAt: time,
  kph: number(0, caseLimits.maxKph),
  wet: oneOf(true, false, null),
  accuracy: number(0, caseLimits.maxAccuracyM),
  noiseM: list(number(-1000, 1000), 1, caseLimits.maxNoise),
  outages: list(pair(time, time), 0, caseLimits.maxOutages),
  speedKnown: bool,
  trace: optional(list(pair(whole(0, caseLimits.maxTraceMs), metres), 2, caseLimits.maxTracePoints)),
  pollPhaseMs: whole(0, pollMs - 1),
  speech: optional(oneOf('available', 'muted', 'unsupported')),
})
/** One line of plain text. Control, invisible and direction-changing characters could forge
 * a line in a terminal, so they are refused. */
const plain = /^[^\p{Cc}\p{Cf}\p{Zl}\p{Zp}]*$/u
const label = text(200, plain)
const empty = (check: Check<string>): Check<string> => (x, path) => (x === '' ? '' : check(x, path))
const count = whole(0, caseLimits.maxReports)
const result = number(-caseLimits.maxScenarioMs * 2, caseLimits.maxScenarioMs * 2)
const step = shape<Step>({
  atMs: time, community: label, communityCount: count, site: label, siteId: orNull(label),
  evidence: empty(label), text: orNull(label), source: orNull(label), alert: empty(label), gapM: list(metres, 0, 2),
})
const expected = shape<CaseExpectation>({
  policy: label,
  steps: list(step, 0, caseLimits.maxSteps),
  serverQuorumMs: orNull(result),
  clientQuorumMs: orNull(result),
  communityFirstAheadMs: orNull(result),
  siteFirstAheadMs: orNull(result),
  brakeAtMs: orNull(result),
  marginMs: orNull(result),
  outcome: oneOf('timely', 'late', 'missed', 'unavailable'),
})
const wholeCase = shape<CrossingCase>({
  schema: oneOf(caseSchema),
  id: text(64, /^[a-z0-9][a-z0-9-]*$/),
  title: label,
  provenance: text(400, plain),
  // Leaves room for the scenario and a clock shift inside the range of a date.
  epochMs: whole(caseLimits.maxClockShiftMs + 1, 8_600_000_000_000_000),
  inputs: shape<CrossingCase['inputs']>({
    recipientOfflineFromMs: orNull(time),
    road: oneOf('matched', 'ambiguous', 'off-road'),
    corridorId: text(64, /^[a-z0-9][a-z0-9-]*$/),
    sites: list(review, 0, caseLimits.maxSites),
    clockShift: orNull(shape<{ atMs: number; byMs: number }>({
      atMs: time, byMs: whole(-caseLimits.maxClockShiftMs, caseLimits.maxClockShiftMs),
    })),
    reports: list(report, 0, caseLimits.maxReports),
    rider,
  }),
  truth: shape<CrossingCase['truth']>({ hazards: list(hazard, 0, caseLimits.maxHazards) }),
  expected: optional(expected),
})

/** Rules that need more than one field. */
function related(c: CrossingCase) {
  const twice = (ids: string[]) => ids.find((id, i) => ids.indexOf(id) !== i)
  const ids = c.truth.hazards.map((h) => h.id)
  if (twice(ids)) bad('truth.hazards', 'a list with each id once')
  if (twice(c.inputs.sites.map((s) => s.siteId))) bad('inputs.sites', 'a list with each siteId once')
  c.inputs.reports.forEach((r, i) => {
    if (r.hazard !== null && !ids.includes(r.hazard)) bad(`inputs.reports[${i}].hazard`, 'null or the id of a hazard in truth.hazards')
  })
  const { outages, trace } = c.inputs.rider
  outages.forEach(([a, b], i) => {
    if (a >= b) bad(`inputs.rider.outages[${i}]`, 'a start and a later end')
  })
  trace?.forEach(([t], i) => {
    if (i > 0 && t <= trace[i - 1][0]) bad(`inputs.rider.trace[${i}]`, 'later than the point before it')
  })
}

function check(value: unknown): ParsedCase {
  try {
    const schema = (value as { schema?: unknown } | null)?.schema
    if (typeof value === 'object' && value !== null && schema !== caseSchema) throw new Refused('wrong-schema', `schema: this version reads ${caseSchema}`)
    const c = wholeCase(value, '')
    related(c)
    return { ok: true, case: c }
  } catch (error) {
    if (error instanceof Refused) return { ok: false, reason: error.reason, detail: error.message }
    throw error
  }
}

export function parseCase(source: string): ParsedCase {
  const tooLarge = source.length > caseLimits.maxBytes || new TextEncoder().encode(source).length > caseLimits.maxBytes
  if (tooLarge) return { ok: false, reason: 'too-large', detail: `The file is larger than ${caseLimits.maxBytes / 1024} KB` }
  let value: unknown
  try {
    value = JSON.parse(source)
  } catch {
    return { ok: false, reason: 'not-json', detail: 'The file is not valid JSON' }
  }
  return check(value)
}

/** Readable JSON: anything short stays on one line, so noise lists do not fill the file. */
function pretty(value: unknown, indent = ''): string {
  const flat = JSON.stringify(value)
  if (typeof value !== 'object' || value === null || flat.length <= 100) return flat
  const inner = `${indent}  `
  if (Array.isArray(value)) {
    if (value.every((v) => typeof v === 'number')) return flat
    return `[\n${value.map((v) => inner + pretty(v, inner)).join(',\n')}\n${indent}]`
  }
  const rows = Object.entries(value).filter(([, v]) => v !== undefined)
  return `{\n${rows.map(([k, v]) => `${inner}${JSON.stringify(k)}: ${pretty(v, inner)}`).join(',\n')}\n${indent}}`
}

/** The case as a file, with expected taken from a fresh replay and never from the input.
 * Throws when the case breaks a limit, because nobody could import such a file. */
export function exportCase(c: CrossingCase): string {
  const { expected: _old, ...inputs } = c
  const parsed = check(inputs)
  if (!parsed.ok) throw new RangeError(`Cannot export this case. ${parsed.detail}`)
  const file = `${pretty({ ...parsed.case, expected: expectation(replay(parsed.case)) })}\n`
  if (new TextEncoder().encode(file).length > caseLimits.maxBytes) throw new RangeError('Cannot export this case. The file would be too large.')
  return file
}

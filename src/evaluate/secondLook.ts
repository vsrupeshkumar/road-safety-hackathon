// Trial 3 (docs/Crossing-Protocol.md): what a second pair of eyes does to the wrong alerts.
// The first survey is the one of crossingWorld.ts, with all its mistakes. Further people
// look at the same places with the same mistake rates. The release rule is the product's own
// (src/secondLook.ts). All rates are assumptions.
import type { SiteReview } from '../crossing.ts'
import { rng } from '../presets.ts'
import { lengthM } from '../route.ts'
import { difference, lookOf, settle, type Look } from '../secondLook.ts'
import { blindOn, dayMs, studyStartMs, worldAssumptions as W, type Inventory, type SurveyEntry } from './crossingWorld.ts'

export const lookAssumptions = {
  /** Same rates as the first survey: 15% missed, about 1 record in 10 each for the wrong
   * direction and for a place 60 to 150 m off, 1 of 4 clear crossings called blocked. */
  missed: W.omittedShare,
  wrongDirection: 0.1,
  grossOffset: 0.1,
  clearCalledBlocked: 0.25,
  /** Each further visit delays the record by this many days. */
  visitLagDays: [3, 14],
  /** How often a later person repeats the first answer, right or wrong, instead of looking
   * for themselves. The main case is 0.25. */
  copied: [0, 0.25, 0.5],
} as const
const A = lookAssumptions

export type Rule = 'two' | 'two-of-three'
export type Released = { survey: SurveyEntry[]; visits: number; first: number; released: number; corrected: number }

/** One later person at one place. The random draws do not depend on the outcome, so every
 * rule and every copying rate sees the same people. */
function lookAt(inventory: Inventory, entry: SurveyEntry, record: SiteReview, r: () => number, copied: number): Look {
  const u = (lo: number, hi: number) => lo + (hi - lo) * r()
  const copies = r() < copied
  const luck = r()
  const side = r() < 0.5 ? 1 : -1
  const far = (r() < 0.5 ? 1 : -1) * u(W.grossOffsetM[0], W.grossOffsetM[1])
  const near = W.offsetSigmaM * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r())
  const half = u(W.intervalHalfM[0], W.intervalHalfM[1])
  if (copies) return lookOf(record)
  const c = inventory.crossings.find((x) => x.id === entry.crossing)
  // There is no crossing at this place at all, so there is nothing to call blocked.
  if (!c) return { sees: 'clear' }
  const at = (direction: 1 | -1, shift: number): Look => ({
    sees: 'blocked', direction,
    fromM: Math.max(0, Math.round(c.m + shift - half)), toM: Math.min(lengthM, Math.round(c.m + shift + half)),
  })
  const blind = blindOn(c, (record.reviewedAtMs - studyStartMs) / dayMs)
  if (!blind.length) return luck < A.clearCalledBlocked ? at(side, near) : { sees: 'clear' }
  const dir = blind.length === 1 ? blind[0] : record.direction
  if (luck < A.missed) return { sees: 'clear' }
  if (luck < A.missed + A.grossOffset) return at(dir, far)
  if (blind.length === 1 && luck < A.missed + A.grossOffset + A.wrongDirection) return at(-dir as 1 | -1, near)
  return at(dir, near)
}

const ranked = (survey: SurveyEntry[]) => {
  let rank = 0
  return survey.map((e) => (e.record ? { ...e, packRank: rank++ } : e))
}
/** The survey after the release rule. A refused record is not on any phone. */
export function release(inventory: Inventory, survey: readonly SurveyEntry[], rule: Rule, copied: number, seed: number): Released {
  const r = rng(seed)
  const out: Released = { survey: [], visits: 0, first: 0, released: 0, corrected: 0 }
  out.survey = ranked(survey.map((e) => {
    // Always drawn, so that one record never shifts the luck of the next.
    const own = rng(Math.floor(r() * 2 ** 31))
    if (!e.record || e.record.state === 'draft') return e
    out.first++
    const looks: Look[] = [lookOf(e.record), lookAt(inventory, e, e.record, own, copied)]
    if (rule === 'two-of-three' && difference(looks[0], looks[1])) looks.push(lookAt(inventory, e, e.record, own, copied))
    const lag = rng(Math.floor(own() * 2 ** 31))
    const days = looks.slice(1).reduce((n) => n + Math.round(A.visitLagDays[0] + (A.visitLagDays[1] - A.visitLagDays[0]) * lag()), 0)
    out.visits += looks.length
    const s = settle(looks)
    if (s.state !== 'agreed') return { ...e, record: null }
    out.released++
    if (s.by[0] !== 0) out.corrected++
    const { direction, fromM, toM } = s.look
    return { ...e, record: { ...e.record, direction, fromM, toM }, installedOnDay: e.installedOnDay + days }
  }))
  return out
}
/** Control: throw away the same number of records at random. Shows what fewer records alone do. */
export function dropAtRandom(survey: readonly SurveyEntry[], keep: number, seed: number): SurveyEntry[] {
  const r = rng(seed)
  const luck = survey.map((e, i) => ({ i, usable: e.record?.state === 'reviewed', x: r() }))
  const kept = new Set(luck.filter((l) => l.usable).sort((a, b) => a.x - b.x).slice(0, keep).map((l) => l.i))
  return ranked(survey.map((e, i) => (e.record?.state === 'reviewed' && !kept.has(i) ? { ...e, record: null } : e)))
}

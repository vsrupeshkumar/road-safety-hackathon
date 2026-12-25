// The release rule for a site review: two people must agree before it may warn anyone.
// Each person looks at the place and writes down what they saw without seeing the other
// answer. When the first two differ, a third person looks, and two of the three must agree.
// Pure: used by the page (crossingPack.ts) and by the experiment (evaluate/secondLook.ts).
import type { SiteReview } from './crossing.ts'

export type Look =
  | { sees: 'blocked'; direction: 1 | -1; fromM: number; toM: number }
  | { sees: 'clear' }

export const lookSettings = {
  /** Two looks mean the same place when their middles are at most this far apart. It is the
   * size of one group cell and the tolerance of the locked experiment. */
  maxGapM: 50,
  maxLooks: 3,
} as const

export const lookOf = (r: Pick<SiteReview, 'direction' | 'fromM' | 'toM'>): Look =>
  ({ sees: 'blocked', direction: r.direction, fromM: r.fromM, toM: r.toM })

export type Difference = 'one-saw-a-clear-view' | 'other-direction' | 'other-place'
/** null when both people describe the same thing. */
export function difference(a: Look, b: Look): Difference | null {
  if (a.sees === 'clear' || b.sees === 'clear') return a.sees === b.sees ? null : 'one-saw-a-clear-view'
  if (a.direction !== b.direction) return 'other-direction'
  return Math.abs(a.fromM + a.toM - b.fromM - b.toM) / 2 > lookSettings.maxGapM ? 'other-place' : null
}

export type Settled =
  /** by: positions of the two looks that agree. The earlier one is released, never a mix. */
  | { state: 'agreed'; by: [number, number]; look: Extract<Look, { sees: 'blocked' }> }
  | { state: 'clear'; by: [number, number] }
  | { state: 'waiting' }
  | { state: 'unresolved' }
/** Looks in the order they were made. The first pair that agrees decides. */
export function settle(looks: readonly Look[]): Settled {
  for (let j = 1; j < Math.min(looks.length, lookSettings.maxLooks); j++)
    for (let i = 0; i < j; i++) {
      const look = looks[i]
      if (difference(look, looks[j])) continue
      return look.sees === 'clear' ? { state: 'clear', by: [i, j] } : { state: 'agreed', by: [i, j], look }
    }
  return { state: looks.length < lookSettings.maxLooks ? 'waiting' : 'unresolved' }
}

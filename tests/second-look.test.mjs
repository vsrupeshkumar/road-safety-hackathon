// The release rule (two people must agree) and the survey model of trial 3. Tuning worlds only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isReview } from '../src/crossing.ts'
import { difference, lookOf, lookSettings, settle } from '../src/secondLook.ts'
import { makeInventory, makeSurvey } from '../src/evaluate/crossingWorld.ts'
import { dropAtRandom, release } from '../src/evaluate/secondLook.ts'

const a = { sees: 'blocked', direction: 1, fromM: 3900, toM: 3940 }
const near = { ...a, fromM: 3910, toM: 3960 }
const far = { ...a, fromM: 4000, toM: 4040 }
const back = { ...a, direction: -1 }
const clear = { sees: 'clear' }

test('two looks agree only on the same approach and the same place', () => {
  assert.equal(difference(a, near), null)
  assert.equal(difference(a, back), 'other-direction')
  assert.equal(difference(a, far), 'other-place')
  assert.equal(difference(a, clear), 'one-saw-a-clear-view')
  assert.equal(difference(clear, clear), null)
  const shift = (d) => ({ ...a, fromM: a.fromM + d, toM: a.toM + d })
  assert.equal(difference(a, shift(lookSettings.maxGapM)), null)
  assert.equal(difference(a, shift(lookSettings.maxGapM + 1)), 'other-place')
  for (const x of [a, near, far, back, clear]) for (const y of [a, near, far, back, clear]) assert.equal(difference(x, y), difference(y, x))
})

test('one look releases nothing, and a third look settles a difference', () => {
  assert.equal(settle([]).state, 'waiting')
  assert.equal(settle([a]).state, 'waiting')
  assert.deepEqual(settle([a, near]), { state: 'agreed', by: [0, 1], look: a })
  assert.equal(settle([a, back]).state, 'waiting')
  assert.deepEqual(settle([a, back, near]).by, [0, 2])
  // The first person was wrong. The other two correct them.
  assert.deepEqual(settle([back, a, near]), { state: 'agreed', by: [1, 2], look: a })
  assert.equal(settle([a, clear, clear]).state, 'clear')
  assert.equal(settle([a, back, clear]).state, 'unresolved')
  // A fourth answer cannot be collected until one fits.
  assert.equal(settle([a, back, clear, a]).state, 'unresolved')
})

test('the released list holds only records two people agree on, and is repeatable', () => {
  for (let k = 901; k <= 906; k++) {
    const inventory = makeInventory(20261201 + 1000 * k)
    const first = makeSurvey(inventory, 20261202 + 1000 * k, 20261203 + 1000 * k)
    const before = JSON.stringify(first)
    const count = (s) => s.filter((e) => e.record?.state === 'reviewed').length
    for (const rule of ['two', 'two-of-three']) for (const copied of [0, 0.5, 1]) {
      const x = release(inventory, first, rule, copied, k)
      assert.deepEqual(release(inventory, first, rule, copied, k), x)
      assert.equal(count(x.survey), x.released)
      assert.ok(x.survey.every((e) => !e.record || isReview(e.record)))
      assert.deepEqual(x.survey.filter((e) => e.record).map((e) => e.packRank), Array.from(x.survey.filter((e) => e.record).keys()))
      x.survey.forEach((e, i) => {
        if (!e.record) return
        assert.ok(e.record.state === 'draft' || e.installedOnDay > first[i].installedOnDay, 'every further visit costs days')
        if (rule === 'two') assert.deepEqual(e.record, first[i].record)
      })
      // Someone who only copies confirms every mistake.
      if (copied === 1) assert.equal(x.released, x.first)
      else assert.ok(!x.survey.some((e) => copied === 0 && e.error === 'never-existed' && e.record), 'nobody else sees a crossing that is not there')
      assert.equal(count(dropAtRandom(first, x.released, k)), x.released)
    }
    assert.equal(JSON.stringify(first), before)
  }
  assert.deepEqual(settle([lookOf({ direction: 1, fromM: 1, toM: 2 })]), { state: 'waiting' })
})

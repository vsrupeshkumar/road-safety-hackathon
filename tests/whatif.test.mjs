import assert from 'node:assert/strict'
import test from 'node:test'
import { best, change, evaluate, sentence, shareText, starter } from '../src/whatif.ts'

const now = Date.UTC(2026, 11, 20, 6, 0)
const spot = (kind, m, count, confirmed = true) => ({
  key: `${kind}-${Math.floor(m / 50)}`,
  kind,
  m,
  count,
  confirmed,
  last: now,
})
const spots = [
  spot('Pothole', 1000, 3),
  spot('Blind crossing', 2000, 4),
  spot('Loose gravel', 500, 6),
  spot('Pothole', 900, 2, false),
]
const base = { id: 'x', name: 'x', night: false, wet: false, sight: 'clear', speed: 40, fixes: 0 }

test('only confirmed hazards count, and repairs remove the worst first', () => {
  const none = evaluate(spots, base)
  assert.equal(none.total, 3)
  assert.equal(none.left, 3)
  const fixed = evaluate(spots, { ...base, fixes: 1 })
  assert.equal(fixed.left, 2)
  assert.ok(fixed.risk < none.risk)
  assert.equal(evaluate(spots, { ...base, fixes: 99 }).risk, 0)
})

test('night, rain and speed make things worse, never better', () => {
  const day = evaluate(spots, base)
  assert.ok(evaluate(spots, { ...base, night: true }).risk > day.risk)
  assert.ok(evaluate(spots, { ...base, wet: true }).risk > day.risk)
  assert.ok(evaluate(spots, { ...base, speed: 60 }).stop > day.stop)
  assert.ok(evaluate(spots, { ...base, speed: 60 }).minutes < day.minutes)
})

test('a slower rider can stop for hazards a faster one cannot', () => {
  const fast = evaluate(spots, { ...base, night: true, wet: true, speed: 60 })
  const slow = evaluate(spots, { ...base, night: true, wet: true, speed: 20 })
  assert.ok(fast.misses.length > slow.misses.length)
  assert.ok(slow.worst > fast.worst)
})

test('no hazards gives a clean, honest result', () => {
  const r = evaluate([], base)
  assert.equal(r.risk, 0)
  assert.equal(r.worst, null)
  assert.match(sentence(base, r), /No confirmed hazards/)
})

test('best picks the lowest leftover danger, and change reports the difference', () => {
  const a = evaluate(spots, base)
  const b = evaluate(spots, { ...base, fixes: 2 })
  assert.equal(best([a, b]), 1)
  assert.ok(change(a, b) < 0)
  assert.equal(change(a, a), 0)
})

test('the starter variants differ and the share text names the safest one', () => {
  const list = starter(now)
  assert.equal(new Set(list.map((s) => s.name)).size, list.length)
  const results = list.map((s) => evaluate(spots, s))
  const text = shareText(list, results)
  assert.match(text, /demo model, not a crash forecast/)
  assert.match(text, new RegExp(`\\* ${list[best(results)].name}`))
})

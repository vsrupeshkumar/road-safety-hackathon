// Deterministic contract tests with zero tolerance: duplicate votes, cross-group
// mixing, revival of expired evidence and the exact live lifetime boundary.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { createRelay } from '../scripts/relay.mjs'
import { lengthM } from '../src/route.ts'
import { packVote, readVote, profile } from '../src/transfer.ts'
import { corroborate, boundarySplits } from '../src/cluster.ts'
import { boundarySweep, pairSweep, adverseCases } from '../src/evaluate/corroboration.ts'

const minute = 60000
const T0 = 1_766_200_000_000
const room = 'a'.repeat(32)
const dev = (c) => c.repeat(32)
function relay() {
  const db = new DatabaseSync(':memory:')
  const r = createRelay(db, lengthM)
  const send = (device, report, now, group = room) =>
    r.handle({ room: group, device, report }, (status, data) => ({ status, ...data }), now)
  return { db, send }
}
const vote = (at) => ({ segment: 40, kind: 'Pothole', at })
const count = (res) => res.groups.find((g) => g.segment === 40)?.count ?? 0

test('live lifetime: votes at minutes 0, 7 and 14 confirm; a read at minute 15 does not', () => {
  const { db, send } = relay()
  send(dev('1'), vote(T0), T0)
  send(dev('2'), vote(T0 + 7 * minute), T0 + 7 * minute)
  const at14 = send(dev('3'), vote(T0 + 14 * minute), T0 + 14 * minute)
  assert.equal(count(at14), 3)
  // One millisecond before minute 15 it still counts.
  assert.equal(count(send(dev('3'), null, T0 + 15 * minute - 1)), 3)
  // Exclusive boundary: the minute-0 vote is exactly 15 min old and no longer counts.
  const at15 = send(dev('3'), null, T0 + 15 * minute)
  assert.equal(count(at15), 2)
  db.close()
})
test('fourth vote: one old vote expires while three fresh profiles remain confirmed', () => {
  const { db, send } = relay()
  send(dev('1'), vote(T0), T0)
  send(dev('2'), vote(T0 + 5 * minute), T0 + 5 * minute)
  send(dev('3'), vote(T0 + 6 * minute), T0 + 6 * minute)
  send(dev('4'), vote(T0 + 10 * minute), T0 + 10 * minute)
  const r = send(dev('4'), null, T0 + 16 * minute)
  assert.equal(count(r), 3)
  const g = r.groups.find((x) => x.segment === 40)
  assert.equal(g.oldest, T0 + 5 * minute)
  db.close()
})
test('duplicates: a retry, a forwarded copy and a lost acknowledgement count once', async () => {
  const { db, send } = relay()
  const source = await profile(room, 'f'.repeat(32))
  const v = vote(T0)
  // Source sends, acknowledgement lost, source retries twice.
  send(source, v, T0)
  send(source, v, T0 + 5000)
  send(source, v, T0 + 10000)
  // A forwarding phone relays the same signed code as the original source.
  const code = await packVote(room, source, v)
  const decoded = await readVote(room, code, T0 + 20000)
  const r = send(
    decoded.source,
    { segment: decoded.segment, kind: decoded.kind, at: decoded.at },
    T0 + 20000,
  )
  assert.equal(count(r), 1)
  // Retries never move the observation time forward.
  assert.equal(r.groups[0].latest, T0)
  db.close()
})
test('a retry storm near expiry cannot renew a vote; expired evidence is not revived', () => {
  const { db, send } = relay()
  send(dev('1'), vote(T0), T0)
  for (let s = 0; s < 30; s++) send(dev('1'), vote(T0), T0 + 14 * minute + s * 1000)
  const late = send(dev('1'), vote(T0), T0 + 15 * minute)
  assert.equal(late.status, 410)
  assert.equal(count(send(dev('2'), null, T0 + 15 * minute)), 0)
  // A copy of the expired vote delivered later by a peer is still expired.
  assert.equal(send(dev('1'), vote(T0), T0 + 20 * minute).status, 410)
  db.close()
})
test('a clock running ahead cannot extend validity', () => {
  const { db, send } = relay()
  // Phone clock 25 s ahead: accepted, but stored no later than server receipt.
  const r = send(dev('1'), vote(T0 + 25000), T0)
  assert.equal(r.status, 200)
  assert.equal(r.groups[0].latest, T0)
  assert.equal(count(send(dev('1'), null, T0 + 15 * minute)), 0)
  // 31 s ahead is rejected.
  assert.equal(send(dev('2'), vote(T0 + 31000), T0).status, 422)
  db.close()
})
test('groups are isolated and the client receives no contributor identities', () => {
  const { db, send } = relay()
  send(dev('1'), vote(T0), T0)
  const other = send(dev('2'), null, T0, 'b'.repeat(32))
  assert.equal(other.groups.length, 0)
  const mine = send(dev('2'), null, T0)
  assert.deepEqual(Object.keys(mine.groups[0]).sort(), [
    'count',
    'kind',
    'latest',
    'oldest',
    'segment',
  ])
  assert.ok(!JSON.stringify(mine).includes(dev('1')))
  db.close()
})
test('reordered arrival produces the same server aggregate', () => {
  const orders = [
    ['1', '2', '3'],
    ['3', '1', '2'],
    ['2', '3', '1'],
  ]
  const results = orders.map((order) => {
    const { db, send } = relay()
    order.forEach((d, i) => {
      send(dev(d), vote(T0 + Number(d) * 1000), T0 + 10000 + i)
    })
    const out = send(dev('9'), null, T0 + 20000).groups
    db.close()
    return JSON.stringify(out)
  })
  assert.equal(new Set(results).size, 1)
})

test('corroboration: historical 50 m boundary sweep reproduces exactly', () => {
  assert.deepEqual(
    [1, 5, 10, 20].map((d) => boundarySweep(d, 'fixed50').confirmed),
    [48, 40, 30, 10],
  )
})
test('corroboration: bounded span confirms every placement and never chains', () => {
  for (const d of [1, 5, 10, 20]) assert.equal(boundarySweep(d, 'bounded').confirmed, 50)
  for (const gap of [15, 30, 60]) {
    const r = pairSweep(gap, 'bounded')
    assert.equal(r.merged, 0)
    assert.equal(r.correct, 100)
  }
  for (const c of adverseCases('bounded')) assert.ok(c.pass, `${c.name}: ${c.detail}`)
})
test('corroboration: the naive shifted grid merges nearby hazards (kept experimental)', () => {
  assert.equal(boundarySweep(5, 'shifted25').confirmed, 50)
  assert.equal(pairSweep(30, 'shifted25').merged, 100)
})
test('corroboration: delivery duplicates and same-profile repeats add no support', () => {
  const base = { kind: 'Pothole', at: T0, accuracy: 8 }
  const xs = [
    { ...base, id: 'x', m: 100, profile: 'p' },
    { ...base, id: 'x', m: 100, profile: 'p' },
    { ...base, id: 'y', m: 102, profile: 'p', at: T0 - 1000 },
    { ...base, id: 'z', m: 104, profile: 'q' },
  ]
  for (const method of ['fixed50', 'shifted25', 'bounded', 'density']) {
    const c = corroborate(xs, T0, method)
    assert.equal(Math.max(...c.map((k) => k.support)), 2, method)
    assert.ok(!c.some((k) => k.confirmed), method)
  }
})
test('live option 1: adjacent unconfirmed segments are flagged as a possible split, never confirmed', () => {
  const flagged = boundarySplits([
    { segment: 20, kind: 'Pothole', count: 2 },
    { segment: 21, kind: 'Pothole', count: 1 },
    { segment: 30, kind: 'Pothole', count: 3 },
    { segment: 31, kind: 'Pothole', count: 1 },
    { segment: 40, kind: 'Pothole', count: 1 },
    { segment: 41, kind: 'Loose gravel', count: 2 },
  ])
  assert.deepEqual(flagged, [{ kind: 'Pothole', segments: [20, 21], reports: 3 }])
})

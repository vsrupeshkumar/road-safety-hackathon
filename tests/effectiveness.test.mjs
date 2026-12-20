// Warning-effectiveness replay: invariants that must hold for any seed.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deliveries, runScenario, serverState, stopDistance, summarise } from '../src/effectiveness.ts'
import { generate, presets } from '../src/presets.ts'

const byId = (id) => presets.find((p) => p.id === id)
const status = (r, c, hazard = 'h1') =>
  r.outcomes.filter((o) => o.condition === c && o.encounter.hazard === hazard && o.status !== 'not-eligible').map((o) => o.status)

test('condition A never warns and the trajectory is shared by all conditions', () => {
  for (let i = 0; i < 20; i++) {
    const r = runScenario(generate(20261218, i))
    assert.ok(r.outcomes.filter((o) => o.condition === 'A').every((o) => o.firstCorrectAt === null))
    const enc = (c) => JSON.stringify(r.outcomes.filter((o) => o.condition === c).map((o) => [o.encounter.rider, o.encounter.hazard, o.encounter.arriveAt, o.encounter.brakeAt]))
    assert.equal(enc('B'), enc('C'))
    assert.equal(enc('C'), enc('D'))
  }
})

test('two delivery paths for one observation count as one vote', () => {
  const r = runScenario(byId('p01-two-paths-one-vote'))
  assert.ok(r.deliveries.D.length > r.votesAccepted.D)
  assert.equal(r.votesAccepted.D, 3)
  const g = serverState(r.deliveries.D, 10 * 60000)
  assert.equal(Math.max(...g.map((x) => x.count)), 3)
})

test('peer forwarding helps only when a peer with service exists', () => {
  assert.deepEqual(status(runScenario(byId('p05-delayed-handoff')), 'D'), ['timely'])
  assert.deepEqual(status(runScenario(byId('p05-delayed-handoff')), 'C'), ['missed'])
  assert.deepEqual(status(runScenario(byId('p06-no-peer')), 'D'), ['missed'])
})

test('a forwarded code older than the 15 min lifetime is refused', () => {
  const s = structuredClone(byId('p05-delayed-handoff'))
  for (const r of s.reports) if (r.peer) r.peer.handlingMs = 16 * 60000
  assert.ok(deliveries(s, true).every((d) => d.path !== 'peer'))
})

test('report arrival order does not change outcomes', () => {
  for (const id of ['p02-boundary', 'p04-opposing', 'p15-compound']) {
    const s = byId(id)
    const flipped = { ...s, reports: [...s.reports].reverse() }
    const key = (r) => JSON.stringify(r.outcomes.map((o) => [o.condition, o.encounter.rider, o.encounter.hazard, o.status, o.leadS]))
    assert.equal(key(runScenario(s)), key(runScenario(flipped)))
  }
})

test('the hidden truth position does not leak into what the rider sees', () => {
  // Moving the true hazard by 10 m without moving the reports must not change when
  // the rider first sees a warning; only the scoring (arrival, braking point) moves.
  const s = byId('p07-gps-outage')
  const moved = structuredClone(s)
  moved.hazards[0].m += 10
  for (const r of moved.reports) r.errorM -= 10
  const first = (r) => r.outcomes.filter((o) => o.condition === 'C').map((o) => o.firstCorrectAt)
  assert.deepEqual(first(runScenario(s)), first(runScenario(moved)))
})

test('wet roads need more distance; the same warning can be timely dry and late wet', () => {
  assert.ok(stopDistance(50, true) > stopDistance(50, false))
  assert.equal(stopDistance(50, null), stopDistance(50, true))
  const r = runScenario(byId('p10-wet-dry'))
  const st = (rider) => r.outcomes.find((o) => o.condition === 'C' && o.encounter.rider === rider).status
  assert.equal(st('Dry rider'), 'timely')
  assert.equal(st('Wet rider'), 'late')
})

test('proximity alerts for passed hazards; RoadRelay does not in the passed-vs-ahead preset', () => {
  const r = runScenario(byId('p03-passed-vs-ahead'))
  assert.ok(r.falseAlerts.some((f) => f.condition === 'B' && f.kind === 'passed'))
  assert.ok(!r.falseAlerts.some((f) => f.condition === 'C'))
})

test('runs are deterministic for a seed', () => {
  const a = summarise([0, 1, 2, 3, 4].map((i) => runScenario(generate(20261218, i))))
  const b = summarise([0, 1, 2, 3, 4].map((i) => runScenario(generate(20261218, i))))
  assert.deepEqual(a, b)
})

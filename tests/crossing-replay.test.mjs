// The reviewer replay, the poll edge, the case file reader and the bundled fixtures.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { runScenario } from '../src/effectiveness.ts'
import { generate, presets } from '../src/presets.ts'
import {
  crossingCase, demoSites, expectation, firstDifference, pollEdges, replay, steps,
} from '../src/evaluate/crossing.ts'
import { caseLimits, exportCase, parseCase } from '../src/evaluate/crossingCase.ts'

const site = demoSites[0]
const dir = new URL('../examples/crossing/fixtures/', import.meta.url)
const names = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5))
const text = (name) => readFileSync(new URL(`${name}.json`, dir), 'utf8')
const load = (name) => {
  const parsed = parseCase(text(name))
  assert.ok(parsed.ok, `${name}: ${parsed.detail}`)
  return parsed.case
}
const decisions = (r) => r.frames.map((f) => f.decision)
const alerts = (r) => r.frames.flatMap((f) => f.decision.announce.map((a) => [f.atMs, a]))

// ---------------------------------------------------------------- the frozen p13 numbers
const pick = (r) => [r.serverQuorumMs, r.clientQuorumMs, r.community.firstAheadMs, r.community.outcome]
test('p13: the original run and both sides of the 317 s poll are frozen', () => {
  const run = (thirdUploadMs) => replay(crossingCase('p13', 'p13', { thirdUploadMs }))
  const normal = run(undefined)
  assert.deepEqual(pick(normal), [182000, 240000, 274000, 'timely'])
  assert.ok(Math.abs(normal.community.marginMs - 47819.753) < 0.001)
  assert.ok(Math.abs(normal.community.brakeAtMs - 321819.753) < 0.001)
  assert.deepEqual(pick(run(137000)), [317000, 317000, 317000, 'timely'])
  assert.deepEqual(pick(run(137001)), [317001, 322000, null, 'missed'])
  // At 322 s the group is there, but only as nearby.
  const late = run(137001).frames.find((f) => f.atMs === 322000)
  assert.deepEqual([late.confirmed, late.decision.community.state, late.previousPollMs, late.nextPollMs], [true, 'nearby', 322000, 327000])
})

test('the edge is found by running both sides of every poll', () => {
  const edge = (base, index) => pollEdges(base, index).map((e) => [e.pollMs, e.onTime.uploadMs, e.oneMsLater.uploadMs, e.onTime.replay.community.outcome, e.oneMsLater.replay.community.outcome])
  const base = crossingCase('p13', 'p13')
  assert.deepEqual(edge(base), [[317000, 137000, 137001, 'timely', 'missed']])
  assert.deepEqual(edge(base, 0), [[317000, 257000, 257001, 'timely', 'missed']])
  // The edge follows the polling phase of the phone.
  assert.deepEqual(edge(crossingCase('p13', 'p13', { pollPhaseMs: 1500 }))[0].slice(0, 2), [316500, 136500])
  // Another hazard first in the list, no crossing at all, no third report.
  const mixed = structuredClone(base)
  mixed.truth.hazards.unshift({ id: 'p', kind: 'Pothole', m: 3500, onset: 0 })
  assert.deepEqual(edge(mixed), edge(base))
  assert.deepEqual(edge({ ...base, truth: { hazards: [] }, inputs: { ...base.inputs, reports: [] } }), [])
  assert.deepEqual(edge(crossingCase('p13', 'p13', { reports: 2 })), [])
  // A third phone that is offline until 300 s has the same poll with a shorter delay.
  const offline = structuredClone(base)
  Object.assign(offline.inputs.reports[2], { online: false, reconnectAt: 300000 })
  assert.deepEqual(edge(offline).map((e) => e.slice(0, 2)), [[317000, 17000]])
})

// ---------------------------------------------------------------- same policy as the locked experiment
test('without sites every community decision equals condition D of the locked experiment', () => {
  const scenarios = [...presets.filter((p) => p.riders.length), ...Array.from({ length: 60 }, (_, i) => generate(20261225, i))]
  let compared = 0
  for (const s of scenarios)
    for (const rider of s.riders) {
      const locked = runScenario({ ...s, riders: [rider] }, { frames: true }).frames[`D:${rider.id}`]
      const c = crossingCase('x', 'x')
      c.inputs.reports = s.reports
      c.inputs.rider = rider
      c.truth.hazards = s.hazards
      for (const useSites of [false, true]) {
        c.inputs.sites = useSites ? [site] : []
        const mine = replay(c).frames.map((f) => {
          const d = f.decision.community
          return 'key' in d ? [f.atMs, `${d.kind} @${d.m}`, d.state === 'ahead' ? 'ahead' : 'uncertain'] : [f.atMs, null, null]
        })
        assert.deepEqual(mine, locked.map((f) => [f.t, f.shown, f.shown && f.state]), `${s.id}, sites ${useSites}`)
      }
      compared += locked.length
    }
  assert.ok(compared > 5000)
})

test('hidden truth never reaches the policy', () => {
  for (const o of [{}, { sites: [site] }, { sites: [site], reports: 2, recipientOfflineFromMs: 200000 }]) {
    const base = crossingCase('x', 'x', o)
    const seen = decisions(replay(base))
    for (const move of [-1500, -37, 250, 1700]) {
      // The crossing is elsewhere, and the reports carry the opposite error. The phone sees the same.
      const c = structuredClone(base)
      c.truth.hazards[0].m += move
      for (const r of c.inputs.reports) r.errorM -= move
      assert.deepEqual(decisions(replay(c)), seen)
    }
    const onset = structuredClone(base)
    onset.truth.hazards[0].onset = 300000
    assert.deepEqual(decisions(replay(onset)), seen)
  }
})

test('two reports held by an offline phone stay two, and later reports never arrive', () => {
  const offline = replay(crossingCase('x', 'x', { recipientOfflineFromMs: 181999, sites: [site] }))
  assert.equal(offline.peakCommunityCount, 2)
  assert.equal(offline.clientQuorumMs, null)
  assert.ok(offline.frames.every((f) => f.snapshotPollMs === 177000 && !f.online))
  assert.equal(offline.site.outcome, 'timely')
  // A group held offline is dropped when its oldest vote is 15 minutes old.
  const old = crossingCase('x', 'x', { recipientOfflineFromMs: 200000 })
  old.inputs.rider.startAt = 15 * 60000 - 1000 + 60000 - 30000
  const held = replay(old).frames
  assert.equal(held.find((f) => f.atMs === 959000).communityCount, 3)
  assert.equal(held.find((f) => f.atMs === 960000).communityCount, 0)
})

test('a replay is repeatable and does not change its case', () => {
  for (const name of names) {
    const c = load(name)
    const before = JSON.stringify(c)
    assert.deepEqual(replay(c), replay(c))
    assert.equal(JSON.stringify(c), before)
  }
})

// ---------------------------------------------------------------- fixtures
const outcome = {
  'ambiguous-parallel-road': 'missed', 'both-sources': 'timely', 'clock-rollback': 'timely', 'gps-coarse': 'missed', 'gps-outage-7s': 'timely',
  'pothole-and-crossing': 'timely', 'reverse-approach': 'missed', 'review-draft': 'missed', 'review-expired': 'missed',
  'review-expiry-1ms-after-decision': 'timely', 'review-expiry-1ms-before-decision': 'missed', 'review-expiry-at-decision': 'missed',
  'review-withdrawn': 'missed', 'second-crossing': 'timely', 'third-report-137000ms': 'timely', 'third-report-137001ms': 'missed',
  'third-report-2000ms': 'timely', 'two-close-crossings': 'timely', 'two-reports-connected': 'missed', 'two-reports-review-offline': 'timely',
  'wrong-corridor': 'missed',
}
test('every fixture gives its written outcome, and its file is what export writes', () => {
  assert.deepEqual([...names].sort(), Object.keys(outcome).sort())
  for (const name of names) {
    const c = load(name)
    assert.equal(c.id, name)
    const actual = expectation(replay(c))
    assert.equal(firstDifference(c.expected, actual), null, name)
    assert.equal(actual.outcome, outcome[name], name)
    assert.equal(exportCase(c), text(name), name)
  }
})

test('fixtures: alerts, provenance and reasons', () => {
  const run = (name) => replay(load(name))
  assert.deepEqual(alerts(run('two-reports-review-offline')), [[271000, 'reviewed-site']])
  assert.deepEqual(alerts(run('both-sources')), [[271000, 'reviewed-site']])
  assert.deepEqual(alerts(run('gps-outage-7s')), [[271000, 'reviewed-site']])
  assert.deepEqual(alerts(run('pothole-and-crossing')), [[254000, 'community'], [271000, 'reviewed-site']])
  assert.deepEqual(alerts(run('two-close-crossings')), [[271000, 'reviewed-site'], [322000, 'reviewed-site']])
  for (const name of ['two-reports-connected', 'reverse-approach', 'review-withdrawn', 'review-expired', 'wrong-corridor']) assert.deepEqual(alerts(run(name)), [])
  const reasons = (name) => new Set(steps(run(name).frames).map((s) => s.site))
  assert.ok(reasons('reverse-approach').has('opposite-direction'))
  assert.ok(reasons('gps-outage-7s').has('gps-stale'))
  assert.ok(steps(run('second-crossing').frames).some((s) => s.site === 'site-ahead' && s.siteId === 'demo-crossing-2100'))
})

// ---------------------------------------------------------------- expected values
test('the first difference names the earliest decision and field', () => {
  const actual = expectation(replay(load('both-sources')))
  const change = (edit) => {
    const e = structuredClone(actual)
    edit(e)
    return firstDifference(e, actual)
  }
  assert.equal(change(() => {}), null)
  assert.deepEqual(change((e) => (e.steps[3].site = 'passed')), { atMs: 274000, field: 'site', expected: 'passed', actual: 'site-ahead' })
  assert.deepEqual(change((e) => (e.steps[1].atMs -= 1000)), { atMs: 270000, field: 'atMs', expected: 270000, actual: 271000 })
  // An alert that is missing, a wrong distance or another source text is found too.
  assert.equal(change((e) => (e.steps[1].alert = '')).field, 'alert')
  assert.equal(change((e) => (e.steps[1].gapM = [90])).field, 'gapM')
  assert.equal(change((e) => (e.steps[1].source = 'Detected pedestrian')).field, 'source')
  assert.equal(change((e) => e.steps.pop()).field, 'steps')
  assert.equal(change((e) => (e.marginMs += 0.001)).field, 'marginMs')
  assert.equal(change((e) => (e.policy = 'crossing-policy/0')).field, 'policy')
})

test('export never keeps an old expectation or an unlisted field', () => {
  const c = load('both-sources')
  c.expected.outcome = 'late'
  const again = parseCase(exportCase(c))
  assert.equal(again.case.expected.outcome, 'timely')
  c.inputs.rider.inviteCode = 'secret'
  assert.throws(() => exportCase(c), /inviteCode: unknown field/)
  assert.throws(() => exportCase({ ...load('both-sources'), account: 'x' }), RangeError)
})

test('every preset can be exported and read back with the same result', () => {
  for (const s of presets) {
    const c = crossingCase('x', 'x', { sites: [site] })
    Object.assign(c.inputs, { reports: s.reports, rider: s.riders[0] })
    c.truth.hazards = s.hazards
    const back = parseCase(exportCase(c))
    assert.ok(back.ok, `${s.id}: ${back.detail}`)
    assert.deepEqual(expectation(replay(back.case)), expectation(replay(c)))
  }
})

test('malformed cases are refused with the field that is wrong', () => {
  const refuse = (edit) => {
    const c = structuredClone(load('two-reports-review-offline'))
    edit(c, c.inputs, c.inputs.rider)
    const r = parseCase(JSON.stringify(c))
    assert.equal(r.ok, false, `accepted ${edit}`)
    return `${r.reason} ${r.detail.split(':')[0]}`
  }
  assert.equal(refuse((c) => (c.schema = 'roadrelay.crossing-case/2')), 'wrong-schema schema')
  assert.equal(refuse((c) => (c.note = 'x')), 'unknown-field note')
  assert.equal(refuse((c) => (c.id = '../x')), 'bad-field id')
  // Characters that could clear a terminal or turn the reading direction round.
  for (const x of ['a\u001b[2Jb', 'a\nb', 'a\u202eb', 'a\u200bb']) assert.equal(refuse((c) => (c.title = x)), 'bad-field title')
  assert.equal(refuse((c) => (c['a\u001bb'] = 1)), 'unknown-field a?b')
  assert.equal(refuse((c) => (c.epochMs = 1.5)), 'bad-field epochMs')
  assert.equal(refuse((c) => (c.epochMs = 0)), 'bad-field epochMs')
  assert.equal(refuse((c) => delete c.truth), 'bad-field truth')
  assert.equal(refuse((c) => (c.truth.hazards[0].kind = 'Flood')), 'bad-field truth.hazards[0].kind')
  assert.equal(refuse((c) => c.truth.hazards.push(c.truth.hazards[0])), 'bad-field truth.hazards')
  assert.equal(refuse((_, i) => (i.road = 'maybe')), 'bad-field inputs.road')
  assert.equal(refuse((_, i) => (i.sites[0].toM = 3000)), 'invalid-review inputs.sites[0]')
  assert.equal(refuse((_, i) => i.sites.push(i.sites[0])), 'bad-field inputs.sites')
  assert.equal(refuse((_, i) => (i.reports[0].hazard = 'h9')), 'bad-field inputs.reports[0].hazard')
  assert.equal(refuse((_, i) => (i.reports[0].uploadMs = -1)), 'bad-field inputs.reports[0].uploadMs')
  assert.equal(refuse((_, i) => (i.reports[0].uploadMs = '2000')), 'bad-field inputs.reports[0].uploadMs')
  assert.equal(refuse((_, i) => (i.reports[0].peer = { availableAt: 0, handlingMs: 0 })), 'bad-field inputs.reports[0].peer.online')
  assert.equal(refuse((_, i) => (i.reports = Array(caseLimits.maxReports + 1).fill(i.reports[0]))), 'bad-field inputs.reports')
  assert.equal(refuse((_, i) => (i.recipientOfflineFromMs = undefined)), 'bad-field inputs.recipientOfflineFromMs')
  assert.equal(refuse((_, i) => (i.clockShift = { atMs: 0, byMs: 1e15 })), 'bad-field inputs.clockShift.byMs')
  assert.equal(refuse((_, _i, r) => (r.kph = null)), 'bad-field inputs.rider.kph')
  assert.equal(refuse((_, _i, r) => (r.dir = 0)), 'bad-field inputs.rider.dir')
  assert.equal(refuse((_, _i, r) => (r.noiseM = [])), 'bad-field inputs.rider.noiseM')
  assert.equal(refuse((_, _i, r) => (r.noiseM = Array(caseLimits.maxNoise + 1).fill(0))), 'bad-field inputs.rider.noiseM')
  assert.equal(refuse((_, _i, r) => (r.outages = [[5, 5]])), 'bad-field inputs.rider.outages[0]')
  assert.equal(refuse((_, _i, r) => (r.trace = [[0, 1], [0, 2]])), 'bad-field inputs.rider.trace[1]')
  assert.equal(refuse((_, _i, r) => (r.trace = [[0, 1], [caseLimits.maxTraceMs + 1, 2]])), 'bad-field inputs.rider.trace[1][0]')
  assert.equal(refuse((_, _i, r) => (r.pollPhaseMs = 5000)), 'bad-field inputs.rider.pollPhaseMs')
  assert.equal(refuse((c) => (c.expected.steps[0].extra = 1)), 'bad-expected expected.steps[0].extra')
  assert.equal(refuse((c) => (c.expected.outcome = 'fine')), 'bad-expected expected.outcome')
  assert.equal(refuse((c) => (c.expected = null)), 'bad-expected expected')
  const raw = text('two-reports-review-offline')
  assert.equal(parseCase(raw.replace('"kph": 35', '"kph": 1e999')).reason, 'bad-field')
  assert.equal(parseCase(raw.replace('"kph": 35', '"__proto__": {}, "kph": 35')).reason, 'unknown-field')
  assert.equal(parseCase(raw.slice(0, 500)).reason, 'not-json')
  assert.equal(parseCase(raw + ' '.repeat(caseLimits.maxBytes)).reason, 'too-large')
  for (const x of ['null', '[]', '7', '"x"', '{}']) assert.equal(parseCase(x).ok, false)
})

test('unusual but valid rides finish: standing still, unknown speed, leaving the map, no hazards', () => {
  const score = (edit) => {
    const c = crossingCase('x', 'x', { sites: [site] })
    edit(c, c.inputs.rider)
    const back = parseCase(exportCase(c))
    assert.ok(back.ok, back.detail)
    return replay(back.case).any
  }
  assert.deepEqual(score((_, r) => Object.assign(r, { kph: 0, startM: 3700 })), { firstAheadMs: null, arriveAtMs: null, brakeAtMs: null, marginMs: null, outcome: 'unavailable' })
  assert.equal(score((_, r) => (r.speedKnown = false)).outcome, 'timely')
  assert.equal(score((_, r) => Object.assign(r, { startM: 6400, kph: 200 })).outcome, 'unavailable')
  assert.equal(score((c) => Object.assign(c.inputs, { reports: [] }) && Object.assign(c.truth, { hazards: [] })).outcome, 'unavailable')
})

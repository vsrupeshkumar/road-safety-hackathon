// The crossing decision: time limits, geometry, direction, GPS quality, one alert per approach.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  corridorId, crossingSettings, decideCrossing, geometryVersion, initialState, interval, policyVersion, reasonText,
  reviewErrors, reviewLimits, reviewStatus,
} from '../src/crossing.ts'
import { prioritize } from '../src/approach.ts'
import { lengthM } from '../src/route.ts'
import { demoSites } from '../src/evaluate/crossing.ts'
import { rng } from '../src/presets.ts'

const T = Date.UTC(2026, 11, 21, 1, 30)
const site = demoSites[0]
const group = (m = 3925, over = {}) => ({ key: `${Math.floor(m / 50)}-${over.kind ?? 'Blind crossing'}`, kind: 'Blind crossing', m, count: 3, confirmed: true, last: T, ...over })
const freeze = (x) => {
  if (x && typeof x === 'object' && !Object.isFrozen(x)) Object.values(Object.freeze(x)).forEach(freeze)
  return x
}
/** Points are [seconds, metres or null, extra]. Everything the policy gets is frozen. */
function drive(points, o = {}) {
  let state = freeze(initialState(o.highWaterMs))
  return points.map(([s, m, extra = {}]) => {
    const nowMs = T + s * 1000 + (extra.shiftMs ?? 0)
    const fix = m === null ? null : { t: nowMs, m, accuracy: extra.accuracy ?? o.accuracy ?? 8, speed: 'speed' in extra ? extra.speed : 'speed' in o ? o.speed : 10 }
    const input = { nowMs, fix, road: extra.road ?? o.road ?? 'matched', corridorId: o.corridorId ?? corridorId, community: extra.community ?? o.community ?? [], sites: extra.sites ?? o.sites ?? [site] }
    const { decision, next } = decideCrossing(freeze(input), state)
    state = freeze(next)
    return { s, m, state, ...decision }
  })
}
const line = (from, seconds, m, v = 10) => Array.from({ length: seconds }, (_, i) => [from + i, m + v * i])
/** Ten steady seconds ending at m, so the direction is settled. */
const settle = (m, v = 10, from = 0) => line(from, 10, m - 9 * v, v)
const last = (points, o) => drive(points, o).at(-1)
const alerts = (frames) => frames.flatMap((f) => f.announce.map((a) => `${f.s}:${a}`))

// ---------------------------------------------------------------- time
test('a review counts from reviewedAt and stops exactly at expiry', () => {
  const r = { ...site, reviewedAtMs: T, expiresAtMs: T + 1000 }
  assert.deepEqual([-1, 0, 999, 1000, 1001].map((d) => reviewStatus(r, T + d)), ['future', 'valid', 'valid', 'expired', 'expired'])
  for (const x of [NaN, Infinity, -Infinity]) assert.equal(reviewStatus(r, x), 'invalid')
  const at = T + 9000
  const reason = (expiresAtMs) => last(settle(3700), { sites: [{ ...site, expiresAtMs }] }).site.reason
  assert.deepEqual([reason(at - 1), reason(at), reason(at + 1)], ['review-expired', 'review-expired', 'site-ahead'])
})

test('a review never becomes valid again when the clock steps back, even by less than a second', () => {
  const sites = [{ ...site, expiresAtMs: T + 10000 }]
  const frames = drive([...settle(3700), [10, 3710], [10.5, null, { shiftMs: -900 }], [11, 3720]], { sites })
  assert.deepEqual(frames.slice(-4).map((f) => f.site.reason), ['site-ahead', 'review-expired', 'review-expired', 'review-expired'])
})

test('a clock rollback pauses reviews until the clock catches up', () => {
  const frames = drive([...settle(3600), [10, 3610, { shiftMs: -3600000 }], [11, 3620, { shiftMs: -3600000 }]])
  assert.deepEqual(frames.slice(-3).map((f) => f.site.reason), ['site-ahead', 'clock-rollback', 'clock-rollback'])
  assert.equal(last(settle(3700), { highWaterMs: T + 9000 + crossingSettings.rollbackToleranceMs }).site.reason, 'site-ahead')
  assert.equal(last(settle(3700), { highWaterMs: T + 9001 + crossingSettings.rollbackToleranceMs }).site.reason, 'clock-rollback')
})

test('a clock that is not a number supports nothing and does not switch off rollback checks', () => {
  for (const nowMs of [NaN, Infinity, -Infinity]) {
    const before = drive(settle(3700)).at(-1).state
    const { decision, next } = decideCrossing({ nowMs, fix: null, road: 'matched', corridorId, community: [], sites: [site] }, before)
    assert.equal(decision.site.state, 'suppressed')
    assert.equal(next.highWaterMs, before.highWaterMs)
  }
})

// ---------------------------------------------------------------- geometry
test('signed distances follow the travel direction and are ordered', () => {
  assert.deepEqual(interval(site, 3800, 1), { near: 100, far: 150 })
  assert.deepEqual(interval(site, 3800, -1), { near: -150, far: -100 })
  assert.deepEqual(interval(site, 4000, -1), { near: 50, far: 100 })
  assert.deepEqual(interval(site, 3920, 1), { near: -20, far: 30 })
})

test('only the reported accuracy widens the interval, with no extra 25 m', () => {
  // Steady noise-free movement, so the estimate is the last fix.
  const at = (m, accuracy = 8, v = 10) => last(settle(m, v), { accuracy }).site
  assert.deepEqual([at(3891).reason, at(3891).gapM], ['site-ahead', 9])
  assert.deepEqual([at(3892).reason, at(3892).gapM], ['site-close', 8])
  assert.equal(at(3879, 20).reason, 'site-ahead')
  assert.equal(at(3880, 20).reason, 'site-close')
  assert.equal(at(3920).reason, 'site-close')
  assert.equal(at(3920).gapM, 0)
  assert.equal(at(3950).reason, 'site-close')
  assert.equal(at(3958).reason, 'site-close')
  assert.equal(at(3959).reason, 'passed')
})

test('the horizon is 500 m to the near end, the same from both sides', () => {
  const west = { ...site, direction: -1 }
  assert.equal(last(settle(3400)).site.reason, 'site-ahead')
  assert.equal(last(settle(3399.9)).site.reason, 'beyond-horizon')
  assert.equal(last(settle(4450, -10), { sites: [west] }).site.reason, 'site-ahead')
  assert.equal(last(settle(4450.1, -10), { sites: [west] }).site.reason, 'beyond-horizon')
  assert.equal(last(settle(3959, -10), { sites: [west] }).site.gapM, 9)
  assert.equal(last(settle(3958, -10), { sites: [west] }).site.reason, 'site-close')
})

test('sites at both ends of the corridor work', () => {
  const start = { ...site, fromM: 0, toM: 1, direction: -1 }
  const end = { ...site, fromM: lengthM - 1, toM: lengthM }
  assert.equal(last(settle(100, -10), { sites: [start] }).site.reason, 'site-ahead')
  assert.equal(last(settle(lengthM - 100), { sites: [end] }).site.reason, 'site-ahead')
})

// ---------------------------------------------------------------- direction and GPS
test('the review covers one direction only', () => {
  assert.equal(last(settle(4200, -10)).site.reason, 'opposite-direction')
  assert.equal(last(settle(3700, 10), { sites: [{ ...site, direction: -1 }] }).site.reason, 'opposite-direction')
})

test('the first fix, a stop, a gap and drift never claim ahead', () => {
  const frames = drive(line(0, 3, 3700))
  assert.deepEqual([frames[0].site.reason, frames[0].advisories.length], ['direction-uncertain', 0])
  assert.equal(last([[0, null]]).site.reason, 'gps-missing')
  const drift = rng(5)
  const still = Array.from({ length: 120 }, (_, i) => [i, 3700 + (drift() - 0.5) * 12, { speed: 0.3 }])
  assert.ok(drive(still).every((f) => f.site.reason === 'direction-uncertain' && !f.advisories.length && !f.announce.length))
  const gap = drive([...settle(3600), [14, null], [15, null], [16, null], [40, 3800], [41, 3810]])
  assert.deepEqual(gap.slice(-5).map((f) => f.site.reason), ['site-ahead', 'gps-stale', 'gps-stale', 'direction-uncertain', 'direction-uncertain'])
})

test('coarse, malformed and far-future fixes are refused with a stable reason', () => {
  assert.equal(last(settle(3700), { accuracy: 50 }).site.reason === 'gps-coarse', false)
  assert.equal(last(settle(3700), { accuracy: 50.1 }).site.reason, 'gps-coarse')
  for (const accuracy of [NaN, -1, Infinity]) assert.equal(last([[0, 3700, { accuracy }]]).site.reason, 'gps-coarse')
  for (const m of [NaN, Infinity]) assert.equal(last([[0, m]]).site.state, 'suppressed')
  const fix = { t: T + 60000, m: 3700, accuracy: 8, speed: 10 }
  assert.equal(decideCrossing({ nowMs: T, fix, road: 'matched', corridorId, community: [], sites: [site] }, initialState()).decision.site.reason, 'gps-missing')
  // A coarse fix from a minute ago is no longer the reason. There is simply no position.
  assert.equal(last([[0, 3700, { accuracy: 60 }], [60, null]]).site.reason, 'gps-stale')
  assert.equal(last([[0, 3700, { accuracy: 60 }], [1, null]]).site.reason, 'gps-coarse')
})

test('an unknown speed still allows a direction from positions, but not from a slow crawl', () => {
  assert.equal(last(settle(3700), { speed: null }).site.reason, 'site-ahead')
  assert.equal(last(line(0, 10, 3700, 0.5), { speed: null }).site.reason, 'direction-uncertain')
})

test('road and corridor gates', () => {
  assert.equal(last(settle(3700), { road: 'ambiguous' }).site.reason, 'road-ambiguous')
  assert.equal(last(settle(3700), { road: 'off-road' }).site.reason, 'off-road')
  assert.equal(last(settle(3700), { corridorId: 'another-road' }).site.reason, 'wrong-corridor')
  assert.equal(last(settle(3700), { sites: [] }).site.reason, 'no-site')
})

// ---------------------------------------------------------------- records
test('strict validation of a review', () => {
  assert.deepEqual(reviewErrors(site), [])
  const cases = {
    'unknown-field': { note: 'x' }, schema: { schema: 'roadrelay.site/2' }, corridorId: { corridorId: 'x' },
    geometryVersion: { geometryVersion: `${geometryVersion}0` }, direction: { direction: 0 }, reason: { reason: 'dangerous' },
    source: { source: 'official' }, state: { state: 'approved' }, 'expiry-before-review': { expiresAtMs: site.reviewedAtMs },
    'validity-too-long': { expiresAtMs: site.reviewedAtMs + reviewLimits.maxValidityMs + 1 },
  }
  for (const [error, change] of Object.entries(cases)) assert.deepEqual(reviewErrors({ ...site, ...change }), [error])
  for (const [fromM, toM] of [[NaN, 3950], [3950, 3900], [-1, 20], [lengthM, lengthM + 1], [3900, 4100.5], [3900, 3900], ['3900', 3950], [3900, Infinity]])
    assert.deepEqual(reviewErrors({ ...site, fromM, toM }), ['interval'])
  for (const siteId of ['', 'AB', 'a b c', '__proto__', '../etc', 'a'.repeat(65), 7]) assert.deepEqual(reviewErrors({ ...site, siteId }), ['siteId'])
  for (const revision of [0, 1.5, '1', NaN, reviewLimits.maxRevision + 1]) assert.deepEqual(reviewErrors({ ...site, revision }), ['revision'])
  for (const x of [null, undefined, 3, 'x', [], [site]]) assert.deepEqual(reviewErrors(x), ['not-an-object'])
  for (const x of [0, -1, 1.5, NaN, '1', 8640000000000001]) assert.ok(reviewErrors({ ...site, reviewedAtMs: x }).includes('reviewedAtMs'))
})

test('a damaged record in memory cannot stop the decision', () => {
  for (const broken of [null, undefined, {}, { ...site, fromM: NaN }, { ...site, state: 'approved' }]) {
    assert.equal(last(settle(3700), { sites: [broken] }).site.reason, 'review-invalid')
    assert.equal(last(settle(3700), { sites: [broken, site] }).site.reason, 'site-ahead')
  }
})

test('every reason has a sentence, and none says the road is clear', () => {
  const seen = new Set(Object.keys(reasonText))
  assert.equal(seen.size, 19)
  for (const s of Object.values(reasonText)) assert.ok(s.length > 10 && !/clear|safe/i.test(s))
})

// ---------------------------------------------------------------- two sources
test('a review changes no part of the community decision or its count', () => {
  for (const community of [[], [group(3925, { count: 2, confirmed: false })], [group()], [group(3725, { kind: 'Pothole', count: 5 }), group()]]) {
    const ride = [...line(0, 62, 3390), [70, null], ...line(80, 10, 4100)]
    const without = drive(ride, { community, sites: [] })
    const withSite = drive(ride, { community })
    assert.deepEqual(withSite.map((f) => f.community), without.map((f) => f.community))
    for (const f of withSite) for (const a of f.advisories) if (a.spotKey) assert.match(a.source, new RegExp(`^${community.find((s) => s.key === a.spotKey).count} rider reports`))
  }
})

test('the community decision is exactly the production call', () => {
  const community = [group(3725, { kind: 'Pothole' }), group()]
  let state = initialState()
  for (const [s, m] of line(0, 70, 3390)) {
    const nowMs = T + s * 1000
    const { decision, next } = decideCrossing({ nowMs, fix: { t: nowMs, m, accuracy: 8, speed: 10 }, road: 'matched', corridorId, community, sites: [site] }, state)
    state = next
    const p = prioritize(community, [...next.track], nowMs)
    assert.equal(decision.community.key, (p.ahead ?? p.nearby)?.key)
    assert.equal(decision.community.state, p.ahead ? 'ahead' : p.nearby ? 'nearby' : 'suppressed')
  }
})

test('two reports and a review stay two reports', () => {
  const f = last(settle(3700), { community: [group(3925, { count: 2, confirmed: false })] })
  assert.equal(f.community.reason, 'no-confirmed-group')
  assert.deepEqual(f.advisories.map((a) => [a.evidence, a.source]), [[['reviewed-site'], 'Offline site review · simulation']])
})

test('one advisory with both sources only when they clearly match', () => {
  const both = last(settle(3700), { community: [group()] })
  assert.deepEqual(both.advisories.map((a) => a.evidence), [['community', 'reviewed-site']])
  assert.equal(both.advisories[0].source, '3 rider reports · Offline site review · simulation')
  const lines = (o) => last(settle(3700), o).advisories.map((a) => a.evidence.join('+'))
  // The interval only touches the segment, so it is not an overlap.
  assert.deepEqual(lines({ community: [group()], sites: [{ ...site, fromM: 3950, toM: 3990 }] }), ['community', 'reviewed-site'])
  // Two reviewed intervals in one segment.
  assert.deepEqual(lines({ community: [group()], sites: [{ ...site, toM: 3920 }, { ...site, siteId: 'demo-b', fromM: 3930 }] }), ['community', 'reviewed-site'])
  // A review of the other direction does not make it unclear.
  assert.deepEqual(lines({ community: [group()], sites: [site, { ...site, siteId: 'demo-b', direction: -1 }] }), ['community+reviewed-site'])
  // A different kind of hazard in the same segment.
  assert.deepEqual(lines({ community: [group(3925, { kind: 'Pothole' })] }), ['community', 'reviewed-site'])
})

test('a review never removes or outranks a warning for a different hazard', () => {
  const community = [group(3725, { kind: 'Pothole' })]
  const f = last(settle(3600), { community })
  assert.deepEqual(f.advisories.map((a) => a.kind), ['Pothole', 'Blind crossing'])
  // Also when the reviewed crossing is nearer than the pothole.
  const g = last(settle(3700), { community: [group(4025, { kind: 'Pothole' })] })
  assert.deepEqual(g.advisories.map((a) => a.kind), ['Pothole', 'Blind crossing'])
})

// ---------------------------------------------------------------- one alert per approach
test('one approach gives one alert, whichever source is first', () => {
  const ride = line(0, 80, 3300)
  assert.deepEqual(alerts(drive(ride)), ['10:reviewed-site'])
  assert.deepEqual(alerts(drive(ride, { community: [group()] })), ['10:reviewed-site'])
  assert.deepEqual(alerts(drive(ride, { community: [group()], sites: [] })), ['13:community'])
  // The group is on screen first and the review is installed during the approach.
  const late = ride.map(([s, m]) => [s, m, { sites: s < 30 ? [] : [site] }])
  assert.deepEqual(alerts(drive(late, { community: [group()] })), ['13:community'])
  // Both appear on the same decision.
  const same = ride.map(([s, m]) => [s, m, { sites: s < 30 ? [] : [site], community: s < 30 ? [] : [group()] }])
  assert.deepEqual(alerts(drive(same)), ['30:community'])
  assert.deepEqual(alerts(drive(line(0, 80, 4600, -10), { sites: [{ ...site, direction: -1 }] })), ['15:reviewed-site'])
})

test('a queue at the horizon does not repeat the alert', () => {
  const queue = Array.from({ length: 300 }, (_, i) => [15 + i, 3400 + (i % 2 ? 9 : -9), { speed: 0.2 }])
  const frames = drive([...line(0, 15, 3270), ...queue, ...line(315, 60, 3405)])
  assert.ok(frames.some((f) => f.site.reason === 'beyond-horizon' && f.s > 15))
  assert.deepEqual(alerts(frames), ['13:reviewed-site'])
})

test('two neighbouring group segments do not take turns alerting', () => {
  const ride = [...line(0, 38, 3520), ...[3893, 3895, 3890, 3894, 3891, 3897, 3907].map((m, i) => [38 + i, m])]
  const frames = drive(ride, { sites: [], community: [group(3925), group(3975)] })
  const keys = frames.map((f) => f.community.state === 'ahead' && f.community.key).filter(Boolean)
  assert.ok(keys.lastIndexOf('78-Blind crossing') > keys.indexOf('79-Blind crossing'), 'the test must flicker')
  assert.deepEqual(alerts(frames), ['2:community', '38:community'])
})

test('a group beside the reviewed interval keeps its own line but shares one alert', () => {
  const frames = drive(line(0, 60, 3350), { sites: [{ ...site, fromM: 3950, toM: 3990 }], community: [group()] })
  assert.ok(frames.some((f) => f.advisories.length === 2))
  assert.deepEqual(alerts(frames), ['8:community'])
  const apart = drive(line(0, 60, 3350), { sites: [{ ...site, fromM: 3980, toM: 4000 }], community: [group()] })
  assert.deepEqual(alerts(apart), ['8:community', '13:reviewed-site'])
})

test('two close crossings each get an alert, with or without a group', () => {
  const sites = [{ ...site, fromM: 3895, toM: 3910 }, { ...site, siteId: 'demo-b', fromM: 3940, toM: 3960 }]
  for (const community of [[], [group()]]) {
    const frames = drive(line(0, 65, 3350), { sites, community })
    const begun = frames.filter((f) => f.announce.length).map((f) => f.site.siteId)
    assert.deepEqual(begun, ['demo-crossing-3900', 'demo-b'])
  }
})

test('two directions of one crossing are separate records', () => {
  const sites = [site, { ...site, siteId: 'demo-west', direction: -1 }]
  const frames = drive([...line(0, 80, 3300), ...line(80, 80, 4090, -10)], { sites })
  assert.deepEqual(frames.filter((f) => f.announce.length).map((f) => f.site.siteId), ['demo-crossing-3900', 'demo-west'])
})

test('re-entry alerts again only 60 s after the last approach ended', () => {
  // Ride to 3,690 m, turn round, ride away for some seconds, turn again.
  const back = (away) => alerts(drive([...line(0, 40, 3300), ...line(40, away, 3690, -10), ...line(40 + away, 60, 3690 - 10 * away)]))
  assert.equal(back(20).length, 1)
  assert.equal(back(50).length, 2)
  // The group follows the same rule.
  const loop = [...line(0, 90, 3300), ...line(90, 90, 4190, -10), ...line(180, 90, 3300)]
  assert.deepEqual(alerts(drive(loop, { sites: [], community: [group()] })).map((a) => Number.parseInt(a, 10) > 180), [false, true])
})

test('an approach that was never seen to end is forgotten after ten minutes', () => {
  const ride = (minutes) => [
    ...line(0, 30, 3350), ...Array.from({ length: minutes * 60 }, (_, i) => [30 + i, 3650, { road: 'off-road' }]), ...line(30 + minutes * 60, 30, 3350),
  ]
  assert.equal(alerts(drive(ride(5))).length, 1)
  assert.equal(alerts(drive(ride(11))).length, 2)
})

test('a short GPS outage does not repeat the alert', () => {
  const frames = drive([...line(0, 30, 3300), ...Array.from({ length: 7 }, (_, i) => [30 + i, null]), ...line(37, 30, 3670)])
  assert.ok(frames.some((f) => f.site.reason === 'gps-stale'))
  assert.deepEqual(alerts(frames), ['10:reviewed-site'])
})

// ---------------------------------------------------------------- purity
test('inputs and states are not changed, and a reused fix object is harmless', () => {
  // drive() freezes every input and state, so a write would already have thrown.
  const frames = drive(line(0, 60, 3350), { community: [group()] })
  assert.equal(frames[0].policy, policyVersion)
  const fix = { t: 0, m: 0, accuracy: 8, speed: 10 }
  let state = initialState()
  let reason
  for (let i = 0; i < 10; i++) {
    Object.assign(fix, { t: T + i * 1000, m: 3700 + i * 10 })
    const r = decideCrossing({ nowMs: fix.t, fix, road: 'matched', corridorId, community: [], sites: [site] }, state)
    state = r.next
    reason = r.decision.site.reason
  }
  assert.equal(reason, 'site-ahead')
})

/** Random rides with stops, turns, gaps and noise. */
function wander(seed) {
  const r = rng(seed)
  const points = []
  let m = 3000 + r() * 1800
  let v = (r() < 0.5 ? -1 : 1) * 10
  for (let s = 0; s < 240; s++) {
    if (r() < 0.03) v = [0, 10, -10, 16, -16, 4][Math.floor(r() * 6)]
    m += v
    points.push([s, r() < 0.06 ? null : m + (r() - 0.5) * 16, { speed: r() < 0.2 ? null : Math.abs(v), accuracy: 5 + r() * 48, road: r() < 0.03 ? 'ambiguous' : 'matched' }])
  }
  return points
}

test('property: a record that must not count never gives ahead, and results repeat exactly', () => {
  const never = [
    { ...site, state: 'draft' }, { ...site, state: 'withdrawn' }, { ...site, expiresAtMs: T }, { ...site, reviewedAtMs: T + 1e9 - 1e6, expiresAtMs: T + 1e9 },
    { ...site, corridorId: 'another-road' }, { ...site, geometryVersion: 'old' }, { ...site, toM: 3890 },
  ].map((s, i) => ({ ...s, siteId: `never-${i}` }))
  let claims = 0
  for (let seed = 1; seed <= 60; seed++) {
    const ride = wander(seed)
    const sites = [...never, site, { ...site, siteId: 'demo-west', direction: -1 }]
    const frames = drive(ride, { sites })
    for (const f of frames) {
      assert.ok(!f.site.siteId?.startsWith('never') || f.site.state === 'suppressed')
      if (f.site.state === 'ahead') {
        claims++
        assert.equal(f.direction, f.site.siteId === 'demo-west' ? -1 : 1)
        assert.ok(f.site.gapM > 0 && f.site.gapM <= crossingSettings.horizonM)
      } else assert.ok(f.advisories.every((a) => !a.evidence.includes('reviewed-site')))
    }
    assert.ok(drive(ride, { sites: never }).every((f) => !f.advisories.length && !f.announce.length))
    assert.ok(drive(ride, { sites, corridorId: 'another-road' }).every((f) => f.site.reason === 'wrong-corridor'))
    assert.deepEqual(drive(ride, { sites }), frames)
    // The order in which records are stored does not matter.
    assert.deepEqual(drive(ride, { sites: sites.toReversed() }), frames)
  }
  assert.ok(claims > 500, 'the rides must reach the crossing')
})

test('property: an alert always has its advisory on screen, and never repeats within 60 s', () => {
  for (let seed = 100; seed < 160; seed++) {
    const seen = {}
    for (const f of drive(wander(seed), { community: [group(), group(3725, { kind: 'Pothole' })] })) {
      for (const evidence of f.announce) {
        const a = f.advisories.find((x) => x.evidence.includes(evidence))
        assert.ok(a)
        const id = evidence === 'community' ? a.spotKey : a.siteId
        assert.ok(!(f.s - seen[id] < 60), `seed ${seed}: ${id} at ${seen[id]} and ${f.s}`)
        seen[id] = f.s
      }
    }
  }
})

test('property: one crossing gives one alert in noisy rides, whatever arrives first or late', () => {
  for (let seed = 1; seed <= 700; seed++) {
    const r = rng(seed)
    const bell = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r())
    const direction = r() < 0.5 ? 1 : -1
    const fromM = 3900 + Math.floor(r() * 50)
    const toM = fromM + 5 + Math.floor(r() * 80)
    const at = fromM + r() * (toM - fromM)
    const speed = (15 + r() * 45) / 3.6
    const sigma = 1 + r() * 7
    const accuracy = Math.round(5 + r() * 20)
    const [groupAt, siteAt] = [r() * 60, r() < 0.5 ? 0 : r() * 60]
    const [lost, back] = [r() * 80, r() * 18]
    const ride = Array.from({ length: Math.ceil(900 / speed) }, (_, s) => [
      s, s >= lost && s < lost + back ? null : at + direction * (speed * s - 650) + sigma * bell(),
      { speed: seed % 3 ? speed : null, community: s < groupAt ? [] : [group(Math.floor(at / 50) * 50 + 25)], sites: s < siteAt ? [] : [{ ...site, direction, fromM, toM }] },
    ])
    const n = alerts(drive(ride, { accuracy })).length
    assert.ok(n <= 1, `seed ${seed}: ${n} alerts`)
    if (siteAt === 0) assert.equal(n, 1, `seed ${seed}`)
  }
})

// ---------------------------------------------------------------- found by the second independent review
/** Straight rides with receiver noise that is new every second. */
function noisyRides(n, kph, o) {
  const r = rng(77)
  const bell = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r())
  return Array.from({ length: n }, () => {
    const v = (kph[0] + (kph[1] - kph[0]) * r()) / 3.6
    const accuracy = Math.round(6 + 19 * r())
    return drive(Array.from({ length: Math.ceil(1200 / v) }, (_, s) => [s, 3300 + v * s + (bell() * accuracy) / 2, { speed: v }]), { ...o, accuracy })
  })
}
test('a record for the other direction almost never alerts, also in slow traffic', () => {
  // Policy 1 alerted wrongly in 11% of rides at 25 to 50 km/h and in 59% at 10 to 25 km/h.
  const other = { sites: [{ ...site, direction: -1 }] }
  const wrong = (rides) => rides.filter((f) => alerts(f).length).length / rides.length
  assert.ok(wrong(noisyRides(400, [25, 50], other)) <= 0.005)
  assert.ok(wrong(noisyRides(400, [10, 25], other)) <= 0.02)
  // The right direction still gets its alert, once, in every ride.
  for (const kph of [[25, 50], [10, 25]]) assert.ok(noisyRides(200, kph, {}).every((f) => alerts(f).length === 1))
})

test('a group that was passed is not announced again after one misread direction', () => {
  const repeats = noisyRides(400, [12, 18], { sites: [], community: [group()] }).filter((f) => alerts(f).length > 1).length
  assert.equal(repeats, 0)
})

test('during a GPS gap ahead ends before the rider can have reached the crossing', () => {
  // 20 m/s, last fix 70 m before the interval, then nothing.
  const frames = drive([...settle(3830, 20), [10, null], [11, null], [12, null], [13, null]], { speed: 20 })
  assert.deepEqual(frames.slice(-5).map((f) => f.site.reason), ['site-ahead', 'site-ahead', 'site-ahead', 'site-ahead', 'site-close'])
  assert.deepEqual(frames.slice(-5).map((f) => Math.round(f.site.gapM)), [70, 50, 30, 10, 0])
})

test('with two versions of one record only the newest speaks', () => {
  const gone = { ...site, revision: 2, state: 'withdrawn' }
  for (const sites of [[site, gone], [gone, site], [{ ...site, revision: 2 }, gone]]) assert.equal(last(settle(3700), { sites }).site.reason, 'review-withdrawn')
})

test('one fix from the future or one broken clock value does not end or repeat the alert', () => {
  let state = initialState()
  let told = 0
  let ahead = 0
  for (let i = 0; i < 60; i++) {
    const t = T + i * 1000
    const nowMs = i === 20 ? NaN : i === 25 ? Infinity : t
    const fix = { t: i === 5 ? t + 3_600_000 : t, m: 3300 + 10 * i, accuracy: 8, speed: 10 }
    const r = decideCrossing({ nowMs, fix, road: 'matched', corridorId, community: [], sites: [site] }, state)
    state = r.next
    told += r.decision.announce.length
    if (r.decision.site.state === 'ahead') ahead++
  }
  assert.equal(told, 1)
  assert.ok(ahead > 35)
})

test('a group alert stands for one reviewed crossing, not for the next one', () => {
  // Fast enough to go from ahead of the first crossing to past it in one second.
  const sites = [{ ...site, fromM: 3895, toM: 3900 }, { ...site, siteId: 'demo-b', fromM: 3940, toM: 3960 }]
  const ride = Array.from({ length: 30 }, (_, s) => [s, 3388 + s * 25, { speed: 25, sites: s < 8 ? [] : sites }])
  const frames = drive(ride, { community: [group()], accuracy: 5 })
  assert.deepEqual(frames.filter((f) => f.announce.length).map((f) => [f.announce[0], f.site.siteId]), [['community', undefined], ['reviewed-site', 'demo-b']])
})

test('an alert that began before the last pass does not silence the next approach', () => {
  const lap = (from, m, v) => line(from, 70, m, v)
  const ride = [...lap(0, 3350, 10), ...lap(70, 4050, -10), ...lap(140, 3350, 10), ...lap(210, 4050, -10), ...lap(280, 3350, 10)]
  const frames = drive(ride, { community: [group()] })
  // Three passes in the reviewed direction, at least 60 s apart.
  for (const start of [0, 140, 280]) assert.equal(frames.filter((f) => f.s >= start && f.s < start + 60 && f.announce.length).length, 1, `lap at ${start}`)
})

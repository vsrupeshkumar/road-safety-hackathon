// Crossing Check experiment: the rules of the evaluation itself. Only the tuning seed and
// the old locked seeds are used here. The held-out seeds belong to the script.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { corridorId, isReview } from '../src/crossing.ts'
import { deliveries, runScenario, trueM } from '../src/effectiveness.ts'
import { generate } from '../src/presets.ts'
import { crossingCase, demoSites, replay } from '../src/evaluate/crossing.ts'
import {
  installed, makeInventory, makeScenario, makeSurvey, studyStartMs, dayMs,
} from '../src/evaluate/crossingWorld.ts'
import {
  armKeys, communityLabel, decide, judge, lockedD, observe, referenceCommunity, runTrial, truthOf, usable, verdict,
} from '../src/evaluate/crossingTrial.ts'
import { compare, comparisons, per100, summariseComparison, timing } from '../src/evaluate/crossingStats.ts'

const tuning = 20261225
const inventory = makeInventory()
const survey = makeSurvey(inventory)
const scenarios = Array.from({ length: 30 }, (_, i) => makeScenario(inventory, tuning, i))
const results = scenarios.map((s) => runTrial(s, inventory, survey))

test('the site inventory is fixed before any journey and holds the declared cases', () => {
  assert.deepEqual(makeInventory(), inventory)
  assert.deepEqual(makeSurvey(inventory), survey)
  const blind = inventory.crossings.filter((c) => c.blind.length)
  assert.equal(blind.length, 10)
  assert.ok(blind.some((c) => c.blind.length === 2) && blind.some((c) => c.blind.length === 1))
  assert.ok(blind.some((a) => blind.some((b) => a !== b && Math.abs(a.m - b.m) <= 110)))
  for (const error of ['none', 'omitted', 'wrong-direction', 'gross-offset', 'clear-view', 'never-existed'])
    assert.ok(survey.some((e) => e.error === error), error)
  assert.ok(survey.every((e) => !e.record || isReview(e.record)))
  assert.equal(survey.filter((e) => e.record?.state === 'draft').length, 1)
  // Running scenarios does not change the records.
  assert.deepEqual(makeSurvey(inventory), survey)
})

test('partial packs are nested, and dates decide what is on the phone', () => {
  const ids = (day, coverage) => installed(survey, day, coverage, false).map((r) => r.siteId)
  assert.deepEqual(ids(60, 0), [])
  assert.ok(ids(60, 50).length > 0 && ids(60, 50).length < ids(60, 100).length)
  assert.ok(ids(60, 50).every((id) => ids(60, 100).includes(id)))
  assert.ok(ids(0, 100).length < ids(119, 100).length, 'some records arrive later')
  const withdrawn = survey.find((e) => e.record && e.withdrawnOnDay !== null && e.withdrawnOnDay < 119)
  const state = (knows) => installed(survey, withdrawn.withdrawnOnDay, 100, knows).find((r) => r.siteId === withdrawn.record.siteId).state
  assert.equal(state(true), 'withdrawn')
  assert.equal(state(false), withdrawn.record.state)
})

test('at 0% coverage every decision of E is the decision of D', () => {
  for (const s of scenarios.slice(0, 15)) {
    const ds = deliveries(s.scenario, true)
    for (const j of s.journeys) {
      const o = observe(s, ds, j, inventory.parallel)
      const none = installed(survey, s.day, 0, j.knowsWithdrawals)
      for (const link of ['online', 'offline']) assert.deepEqual(decide(o, 'E', link, none), decide(o, 'D', link, []))
    }
  }
  assert.ok(results.every((r) => r.zeroCoverageMismatches === 0))
})

test('reviews never change a community decision, at any coverage, connected or not', () => {
  assert.ok(results.some((r) => r.traversals.some((t) => t.judged.D.announcements > 0)))
  assert.ok(results.every((r) => r.communityMismatches === 0 && r.ticks > 0))
})

test('arm D reproduces condition D of the locked experiment', () => {
  let warned = 0
  for (const seed of [20261219, 20261222])
    for (let i = 0; i < 50; i++) {
      const s = generate(seed, i)
      const old = runScenario(s)
      const mine = lockedD(s)
      for (const o of old.outcomes.filter((x) => x.condition === 'D')) {
        const first = mine.find((r) => r.rider === o.encounter.rider).first[o.encounter.hazard] ?? null
        assert.equal(first, o.firstCorrectAt, `${s.id} ${o.encounter.rider}`)
        warned += Number(first !== null)
      }
      assert.equal(mine.flatMap((r) => r.falseAlerts).length, old.falseAlerts.filter((f) => f.condition === 'D').length)
    }
  assert.ok(warned > 10)
})

test('the observation agrees with the reviewer replay, connected and cut off', () => {
  for (const options of [{}, { recipientOfflineFromMs: 200_000 }, { reverse: true }, { reports: 2 }]) {
    const c = crossingCase('t', 't', { sites: demoSites, ...options })
    const { rider, recipientOfflineFromMs: cut } = c.inputs
    const scenario = { hazards: c.truth.hazards, reports: c.inputs.reports, riders: [rider] }
    const o = observe({ epochMs: c.epochMs, scenario }, deliveries(scenario, true), { rider, ambiguityDetected: false, cutMs: cut ?? Infinity }, null)
    const mine = decide(o, 'E', 'offline', demoSites)
    const theirs = replay(c).frames
    assert.deepEqual(mine.map((x) => [x.community, x.site]), theirs.map((f) => [f.decision.community, f.decision.site]))
  }
})

test('hidden truth cannot reach the policy: other truth, same observations, same output', () => {
  let changed = 0
  for (const s of scenarios) {
    const moved = structuredClone(s)
    // Hazards move 12 m, the reports still name the same places. Views flip or vanish.
    for (const h of moved.scenario.hazards) {
      h.m += 12
      h.onset = 0
      moved.views[h.id] = h.id === 'x06' ? [] : moved.views[h.id].map((d) => -d)
    }
    for (const r of moved.scenario.reports) r.errorM -= 12
    s.journeys.forEach((j, i) => {
      const other = { ...moved.journeys[i], onParallel: !j.onParallel }
      const a = observe(s, deliveries(s.scenario, true), j, inventory.parallel)
      const b = observe(moved, deliveries(moved.scenario, true), other, inventory.parallel)
      assert.deepEqual(a, b)
      const sites = installed(survey, s.day, 100, j.knowsWithdrawals)
      for (const arm of ['D', 'E', 'S']) {
        const shown = decide(a, arm, 'online', sites)
        assert.deepEqual(shown, decide(b, arm, 'online', sites))
        if (JSON.stringify(judge(shown, truthOf(s, j, inventory), sites, a, true)) !==
          JSON.stringify(judge(shown, truthOf(moved, other, inventory), sites, b, true))) changed++
      }
    })
  }
  assert.ok(changed > 20, 'the score does depend on the truth')
})

// ---------------------------------------------------------------- hand-made rides
const at = Date.UTC(2027, 1, 1)
const site = (o = {}) => ({
  schema: 'roadrelay.site/1', siteId: 'hand-1', corridorId, geometryVersion: demoSites[0].geometryVersion, revision: 1, direction: 1,
  fromM: 2990, toM: 3010, reason: 'obstructed-view', source: 'synthetic-review', state: 'reviewed',
  reviewedAtMs: at - dayMs, expiresAtMs: at + dayMs, ...o,
})
const ride = { id: 'r', startM: 2300, dir: 1, startAt: 0, kph: 36, wet: false, accuracy: 8, noiseM: [0], outages: [], speedKnown: true, pollPhaseMs: 0 }
const hand = (options = {}) => {
  const { hazards = [], reports = [], rider = {}, detected = false, parallel = null, epochMs = at } = options
  const r = { ...ride, ...rider }
  const scenario = { hazards, reports, riders: [r] }
  return { rider: r, o: observe({ epochMs, scenario }, deliveries(scenario, true), { rider: r, ambiguityDetected: detected, cutMs: Infinity }, parallel) }
}
const truth = (o, rider, places) => {
  const t = o.ticks.map((x) => x.nowMs - at)
  return {
    t, m: t.map((x) => trueM(rider, x)), dir: t.map(() => rider.dir),
    places: places.map((p) => ({ kind: 'Blind crossing', onset: 0, dirs: [1], onParallel: false, cleared: false, ...p })),
  }
}

test('unusable records never warn, and the leak counter would notice', () => {
  const { o, rider } = hand()
  const says = (sites, arm = 'E', obs = o) => decide(obs, arm, 'online', sites).some((x) => x.claims.length)
  assert.ok(says([site()]))
  for (const bad of [{ state: 'draft' }, { state: 'withdrawn' }, { expiresAtMs: at }, { reviewedAtMs: at + 200_000 }])
    for (const arm of ['E', 'S']) assert.ok(!says([site(bad)], arm), JSON.stringify(bad))
  assert.ok(!says([site()], 'E', { ...o, corridorId: 'other-road' }))
  // Expiry is exclusive: valid one millisecond before, not at the instant itself.
  assert.ok(usable(site(), at + dayMs - 1) && !usable(site(), at + dayMs) && !usable(site(), at + dayMs + 1))
  assert.ok(usable(site(), at - dayMs) && !usable(site(), at - dayMs - 1))
  // A record that expires in mid-ride stops on that tick.
  const cut = decide(o, 'E', 'online', [site({ expiresAtMs: at + 40_000 })])
  assert.ok(cut[39].claims.length === 1 && cut[40].claims.length === 0)
  const t = truth(o, rider, [{ id: 'x', m: 3000 }])
  const shown = decide(o, 'E', 'online', [site()])
  assert.equal(judge(shown, t, [site()], o, true).leaks, 0)
  assert.ok(judge(shown, t, [site({ state: 'withdrawn' })], o, true).leaks > 0)
})

test('one approach, one alert, and each kind of wrong claim is named', () => {
  const { o, rider } = hand()
  const sites = [site()]
  const shown = decide(o, 'E', 'online', sites)
  const kinds = (places) => judge(shown, truth(o, rider, places), sites, o, true)
  const right = kinds([{ id: 'x', m: 3000 }])
  assert.deepEqual([right.announcements, right.repeats, right.falseAlerts.length, 'x' in right.first], [1, 0, 0, true])
  const first = (places) => kinds(places).falseAlerts[0].kind
  assert.equal(first([]), 'phantom')
  assert.equal(first([{ id: 'x', m: 3000, dirs: [] }]), 'phantom')
  assert.equal(first([{ id: 'x', m: 3000, dirs: [], cleared: true }]), 'stale-label')
  assert.equal(first([{ id: 'x', m: 3000, dirs: [-1] }]), 'wrong-direction')
  assert.equal(first([{ id: 'x', m: 3000, onset: 1e9 }]), 'pre-onset')
  assert.equal(first([{ id: 'x', m: 3000, onParallel: true }]), 'wrong-road')
  assert.equal(first([{ id: 'x', m: 2945 }]), 'passed') // the record stands 45 m too far on
  assert.equal(first([{ id: 'x', m: 2935 }]), 'phantom') // 55 m is outside the tolerance
})

test('one alert is credited to one real crossing only, and the ambiguity is flagged', () => {
  const { o, rider } = hand()
  const sites = [site()]
  const t = truth(o, rider, [{ id: 'near', m: 2990 }, { id: 'far', m: 3050 }])
  const j = judge(decide(o, 'E', 'online', sites), t, sites, o, true)
  assert.deepEqual(Object.keys(j.first), ['near'])
  assert.equal(j.ambiguous, 1)
  const claim = { keys: ['hand-1'], kind: 'Blind crossing', parts: [{ lo: 2990, hi: 3010 }] }
  assert.deepEqual(verdict(claim, t, 75, 'near'), { wrong: 'passed' })
})

test('E abstains where a parallel road cannot be ruled out, the static baseline does not', () => {
  const { o } = hand({ detected: true, parallel: { fromM: 2000, toM: 4000 } })
  assert.ok(decide(o, 'E', 'online', [site()]).every((x) => x.claims.length === 0 && x.site.reason === 'road-ambiguous'))
  assert.ok(decide(o, 'S', 'online', [site()]).some((x) => x.claims.length))
})

test('the static baseline ignores direction, E does not', () => {
  const { o } = hand()
  const other = [site({ direction: -1 })]
  assert.ok(decide(o, 'E', 'online', other).every((x) => x.claims.length === 0))
  assert.equal(decide(o, 'S', 'online', other).flatMap((x) => x.announced).length, 1)
})

test('a competing pothole keeps its warning, its time and its place on the screen', () => {
  const hazards = [{ id: 'p', kind: 'Pothole', m: 2930, onset: 0 }]
  const reports = ['A', 'B', 'C'].map((profile) => ({ profile, hazard: 'p', observedAt: -60_000, errorM: 0, online: true, reconnectAt: null, peer: null, uploadMs: 1000 }))
  const { o } = hand({ hazards, reports })
  const firstPothole = (arm) => decide(o, arm, 'online', [site()]).findIndex((x) => x.claims[0]?.kind === 'Pothole')
  assert.ok(firstPothole('D') >= 0)
  assert.equal(firstPothole('E'), firstPothole('D'))
  assert.equal(firstPothole('S'), firstPothole('D'))
  assert.deepEqual(referenceCommunity(o), decide(o, 'E', 'online', [site()]).map((x) => communityLabel(x.community)))
})

// ---------------------------------------------------------------- counting
test('outcomes are exclusive, add up to the denominator, and undefined ratios are null', () => {
  const all = results.flatMap((r) => r.encounters)
  for (const c of comparisons) {
    const s = summariseComparison(results, c)
    for (const arms of Object.values(s.timing))
      for (const x of Object.values(arms)) assert.equal(x.timely + x.late + x.missed, x.eligible)
    for (const n of Object.keys(s.timing.blindCrossings)) {
      const { blindCrossings: b, reviewedSites: r, unreviewedSites: u, otherHazards: o, allEligible: a } = s.timing
      assert.equal(r[n].timely + u[n].timely, b[n].timely)
      assert.equal(b[n].eligible + o[n].eligible, a[n].eligible)
    }
  }
  assert.ok(all.some((e) => e.outcome.D === 'unavailable'), 'riders who turn round have no braking reference')
  assert.ok(results.some((r) => r.traversals.some((t) => t.negative)))
  assert.equal(per100(0, 0), null)
  const empty = timing([], 'D')
  assert.deepEqual([empty.timelyPer100, empty.medianLeadS, empty.p10LeadS], [null, null, null])
})

test('the paired bootstrap is zero for equal arms and repeats exactly', () => {
  const same = compare(results, 'E:0', 'D')
  assert.deepEqual([same.timelyBlindCrossings.estimate, same.timelyBlindCrossings.low, same.timelyBlindCrossings.high], [0, 0, 0])
  assert.equal(same.supported, false)
  assert.deepEqual(compare(results, 'E:100', 'D'), compare(results, 'E:100', 'D'))
})

test('a scenario gives the same trial every time and dates stay inside the study', () => {
  assert.deepEqual(runTrial(makeScenario(inventory, tuning, 3), inventory, survey), results[3])
  assert.ok(scenarios.every((s) => s.epochMs >= studyStartMs && s.epochMs < studyStartMs + 120 * dayMs))
})

// ---------------------------------------------------------------- script and saved files
const script = (...args) =>
  spawnSync(process.execPath, ['--no-warnings', '--experimental-strip-types', 'scripts/crossing-evaluation.mjs', ...args], { encoding: 'utf8' })

test('the script replays one traversal, refuses bad input, and --quick writes nothing', () => {
  const files = ['docs/results/crossing-evaluation.json', 'src/data/crossing-evaluation.json']
  const before = files.map((f) => (existsSync(f) ? readFileSync(f, 'utf8') : null))
  const one = script('--replay', String(tuning), '1', '2')
  assert.equal(one.status, 0, one.stderr)
  assert.match(one.stdout, /crossing-20261225-1 rider 2/)
  assert.notEqual(script('--replay', 'x', '1', '2').status, 0)
  assert.notEqual(script('--unknown').status, 0)
  const quick = script('--quick')
  assert.equal(quick.status, 0, quick.stderr)
  assert.match(quick.stdout, /Nothing was written/)
  assert.deepEqual(files.map((f) => (existsSync(f) ? readFileSync(f, 'utf8') : null)), before)
})

const saved = 'docs/results/crossing-evaluation.json'
test('the saved results are complete and agree with the summary for the interface', { skip: !existsSync(saved) }, () => {
  const full = JSON.parse(readFileSync(saved, 'utf8'))
  const short = JSON.parse(readFileSync('src/data/crossing-evaluation.json', 'utf8'))
  assert.deepEqual(full.seeds.evaluation, [20270101, 20270102, 20270103, 20270104, 20270105, 20270106])
  assert.ok(full.seeds.scenariosPerSeed >= 200)
  assert.deepEqual(short.gates, full.gates)
  for (const [i, c] of full.comparisons.entries()) {
    assert.deepEqual(short.comparisons[i].timing.blindCrossings, c.timing.blindCrossings)
    for (const x of Object.values(c.timing.allEligible)) assert.equal(x.timely + x.late + x.missed, x.eligible)
  }
  assert.ok(armKeys.length > 0 && full.failedExamples.length > 0)
  assert.doesNotMatch(readFileSync(saved, 'utf8'), /"(timestamp|generatedAt|durationMs)"/)
})

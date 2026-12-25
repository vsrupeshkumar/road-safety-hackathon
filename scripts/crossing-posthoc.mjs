// Post hoc checks on the Crossing Check trial, added after an independent review of the
// held-out result (docs/Crossing-Protocol.md, "Post hoc 2"). The declared trial, its arms
// and its result file are untouched. Everything here was chosen with the result in view.
//
//   N  D plus the same records and the same 300 m as arm S, with one plain direction check:
//      the last fix against a fix at least 5 s older. Hidden once the place is reached.
//      No uncertainty margin, no parallel-road check, no merging with group reports.
//
// npm run crossing:posthoc        about 1 minute, writes two files
import { writeFileSync } from 'node:fs'
import { isMainThread, parentPort, Worker } from 'node:worker_threads'
import { fresh } from '../src/approach.ts'
import { deliveries } from '../src/effectiveness.ts'
import { brakingReference, score } from '../src/evaluate/crossing.ts'
import { burden, compare, timing } from '../src/evaluate/crossingStats.ts'
import { decide, judge, observe, runTrial, trialSettings, truthOf, usable } from '../src/evaluate/crossingTrial.ts'
import { installed, makeInventory, makeScenario, makeSurvey } from '../src/evaluate/crossingWorld.ts'

const seeds = [20270101, 20270102, 20270103, 20270104, 20270105, 20270106]
const perSeed = 200
const chunk = 50
const inventory = makeInventory()
const survey = makeSurvey(inventory)
const span = (r, m) => Math.max(0, r.fromM - m, m - r.toM)

function addDirectional(o, community, sites) {
  let fixes = []
  const alerted = new Set()
  return o.ticks.map((tick, i) => {
    const shown = community[i]
    if (tick.fix) fixes = [...fixes, tick.fix].filter((f) => tick.nowMs - f.t <= 9000)
    const here = fixes.at(-1)
    const before = here && fixes.findLast((f) => here.t - f.t >= 5000)
    if (!before || !fresh(here, tick.nowMs)) return shown
    const dir = Math.sign(here.m - before.m)
    const near = sites
      .filter((r) => usable(r, tick.nowMs) && r.direction === dir && span(r, here.m) <= trialSettings.staticRadiusM && (dir > 0 ? r.fromM > here.m : r.toM < here.m))
      .sort((a, b) => span(a, here.m) - span(b, here.m) || (a.siteId < b.siteId ? -1 : 1))[0]
    if (!near) return shown
    const first = !alerted.has(near.siteId)
    alerted.add(near.siteId)
    return {
      ...shown,
      claims: [...shown.claims, { keys: [near.siteId], kind: 'Blind crossing', parts: [{ lo: near.fromM, hi: near.toM }], siteId: near.siteId }],
      announced: first ? [...shown.announced, near.siteId] : shown.announced,
    }
  })
}

/** Is a correct "ahead" for this hazard still on the screen at the braking point? */
function stillShown(shown, judged, truth, e) {
  const i = truth.t.findLastIndex((t) => t <= e.brakeAtMs)
  const p = truth.places.find((x) => x.id === e.hazard)
  const near = (c) => c.kind === e.kind && c.parts.some((x) => Math.max(0, x.lo - p.m, p.m - x.hi) <= trialSettings.toleranceM)
  return i >= 0 && judged.first[e.hazard] !== undefined && shown[i].claims.some(near)
}

function job({ seed, from, to }) {
  return Array.from({ length: to - from }, (_, k) => {
    const s = makeScenario(inventory, seed, from + k)
    const result = runTrial(s, inventory, survey, ['D', 'D2', 'E:100', 'E2:100'])
    const ds = deliveries(s.scenario, true)
    const more = { shortBlind: 0, shortAll: 0, parallelBlind: 0, parallelAll: 0, onScreen: {} }
    s.journeys.forEach((j, rider) => {
      const o = observe(s, ds, j, inventory.parallel)
      const truth = truthOf(s, j, inventory)
      const sites = installed(survey, s.day, 100, j.knowsWithdrawals)
      const straight = j.role !== 'turns-round'
      const { judged } = result.traversals.find((t) => t.rider === rider)
      const shown = { 'E:100': decide(o, 'E', 'online', sites) }
      // The statistics know the three declared arms only, so N sits in the slot of S here.
      for (const [slot, base, link] of [['S:100', 'D', 'online'], ['S2:100', 'D2', 'offline']]) {
        shown[slot] = addDirectional(o, decide(o, 'D', link, []), sites)
        judged[slot] = judge(shown[slot], truth, sites, o, straight)
        if (judged[slot].leaks || !judged[base]) throw Error('An unusable record was shown')
      }
      for (const e of result.encounters.filter((x) => x.rider === rider)) {
        for (const slot of ['S:100', 'S2:100']) {
          const first = judged[slot].first[e.hazard] ?? null
          if (first !== null) e.firstMs[slot] = first
          e.outcome[slot] = score(first, { arriveAtMs: e.arriveAtMs, brakeAtMs: e.brakeAtMs }).outcome
          e.abstained[slot] = false
        }
        if (e.brakeAtMs === null || e.kind !== 'Blind crossing') continue
        for (const slot of ['E:100', 'S:100'])
          if (e.outcome[slot] === 'timely' && stillShown(shown[slot], judged[slot], truth, e)) more.onScreen[slot] = (more.onScreen[slot] ?? 0) + 1
      }
      if (straight) for (const p of truth.places) {
        const { arriveAtMs } = brakingReference(j.rider, p.m)
        if (arriveAtMs === null || !p.dirs.includes(j.rider.dir) || p.onset >= arriveAtMs) continue
        const kind = p.onParallel ? 'parallel' : Math.abs(p.m - j.rider.startM) < trialSettings.minApproachM ? 'short' : null
        if (!kind) continue
        more[`${kind}All`]++
        if (p.kind === 'Blind crossing') more[`${kind}Blind`]++
      }
    })
    return { result, more }
  })
}

if (!isMainThread) parentPort.on('message', ({ id, input }) => parentPort.postMessage({ id, output: job(input) }))
else {
  const list = seeds.flatMap((seed) => Array.from({ length: perSeed / chunk }, (_, c) => ({ seed, from: c * chunk, to: (c + 1) * chunk })))
  const outputs = Array(list.length)
  let next = 0
  await Promise.all([0, 1].map(() => new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url))
    const give = () => {
      if (next >= list.length) return w.terminate().then(resolve)
      w.postMessage({ id: next, input: list[next++] })
    }
    w.on('error', reject)
    w.on('message', ({ id, output }) => {
      outputs[id] = output
      give()
    })
    give()
  })))
  const all = outputs.flat()
  const results = all.map((x) => x.result)
  const blind = results.flatMap((r) => r.encounters).filter((e) => e.kind === 'Blind crossing')
  const total = (k) => all.reduce((n, x) => n + x.more[k], 0)
  const screen = (k) => all.reduce((n, x) => n + (x.more.onScreen[k] ?? 0), 0)
  const arm = (key) => ({ timing: timing(blind, key), alerts: burden(results, key) })
  const pick = (c) => ({ timelyBlindCrossings: c.timelyBlindCrossings, falseAlerts: c.falseAlerts })
  const out = {
    metric: 'crossing-check-post-hoc',
    note: 'Added after the held-out result was known, following an independent review. Not part of the declared trial. No gate applies to it.',
    command: 'npm run crossing:posthoc',
    seeds,
    armN: 'Same records and 300 m as arm S, plus one direction check. No uncertainty margin, no parallel-road check, no merging with group reports.',
    connected: { E: arm('E:100'), N: arm('S:100'), 'E-minus-N': pick(compare(results, 'E:100', 'S:100')) },
    disconnected: { E2: arm('E2:100'), N2: arm('S2:100'), 'E2-minus-N2': pick(compare(results, 'E2:100', 'S2:100')) },
    timelyAndStillShownAtBrakingPoint: { E: screen('E:100'), N: screen('S:100') },
    encountersNotScored: {
      lessThan500mRidden: { blindCrossings: total('shortBlind'), all: total('shortAll') },
      riderReallyOnTheParallelRoad: { blindCrossings: total('parallelBlind'), all: total('parallelAll') },
    },
  }
  const text = `${JSON.stringify(out, null, 1)}\n`
  writeFileSync('docs/results/crossing-posthoc.json', text)
  writeFileSync('src/data/crossing-posthoc.json', text)
  const show = ({ timing: t, alerts: a }) => ({ timely: t.timely, eligible: t.eligible, false: a.falseAlerts, per100: a.falsePer100Traversals })
  console.table({ E: show(out.connected.E), N: show(out.connected.N), E2: show(out.disconnected.E2), N2: show(out.disconnected.N2) })
  console.dir({ diff: out.connected['E-minus-N'], shown: out.timelyAndStillShownAtBrakingPoint, notScored: out.encountersNotScored }, { depth: 5 })
}

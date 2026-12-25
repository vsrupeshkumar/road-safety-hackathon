// Crossing Check experiment: community warnings alone against community warnings plus
// reviewed crossing sites, and against a simple static alert with the same records.
// Protocol, definitions and gates: docs/Crossing-Protocol.md (declared before the run).
//
//   node --experimental-strip-types scripts/crossing-evaluation.mjs              held-out run, writes the results
//   ... --quick                         40 tuning scenarios, writes nothing
//   ... --tuning                        200 tuning scenarios, writes nothing
//   ... --replay <seed> <index> <rider> one traversal, step by step, all arms
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { isMainThread, parentPort, Worker } from 'node:worker_threads'
import { policyVersion } from '../src/crossing.ts'
import { conditions, deliveries, runScenario, summarise } from '../src/effectiveness.ts'
import { batchRanges, fixtureVersion, generate } from '../src/presets.ts'
import {
  burden, comparisons, failures, gapTable, recordTable, statsSettings, summariseComparison, compare, timing,
} from '../src/evaluate/crossingStats.ts'
import {
  armKeys, armOf, decide, lockedD, observe, runTrial, trialSettings, trialVersion, truthOf, verdict,
} from '../src/evaluate/crossingTrial.ts'
import {
  installed, makeInventory, makeScenario, makeSurvey, worldAssumptions, worldSeeds, worldVersion,
} from '../src/evaluate/crossingWorld.ts'

const heldOut = [20270201, 20270202, 20270203, 20270204, 20270205, 20270206]
const lockedSeeds = [20261219, 20261220, 20261221, 20261222, 20261223, 20261224]
const tuningSeed = 20261225
const perSeed = 200
const chunk = 50
const otherWorlds = 8
const otherScenarios = 60
const slowFactor = 0.45
const workers = 2
const command = 'node --experimental-strip-types scripts/crossing-evaluation.mjs'

const inventory = makeInventory()
const survey = makeSurvey(inventory)

// ------------------------------------------------------------------ jobs, run in workers
const range = (from, to) => Array.from({ length: to - from }, (_, i) => from + i)
const jobs = {
  trial: ({ seed, from, to }) => range(from, to).map((i) => runTrial(makeScenario(inventory, seed, i), inventory, survey)),
  // The same rides at 45% of the speed, about 11 to 23 km/h. Riders who turn round keep theirs.
  slow: ({ seed, from, to }) =>
    range(from, to).map((i) => {
      const s = makeScenario(inventory, seed, i)
      for (const { rider } of s.journeys) if (!rider.trace) rider.kph *= slowFactor
      return runTrial(s, inventory, survey, ['D', 'E:100', 'S:100', 'N:100'])
    }),
  // The original experiment again, and arm D of this one on the same scenarios.
  locked: ({ seed, count }) =>
    range(0, count).map((i) => {
      const s = generate(seed, i)
      const run = runScenario(s)
      const mine = lockedD(s)
      const theirs = run.outcomes.filter((o) => o.condition === 'D')
      return {
        encounters: theirs.length,
        firstDiffers: theirs.filter((o) => (mine.find((r) => r.rider === o.encounter.rider).first[o.encounter.hazard] ?? null) !== o.firstCorrectAt).length,
        falseDiffers: Number(mine.flatMap((r) => r.falseAlerts).length !== run.falseAlerts.filter((f) => f.condition === 'D').length),
        outcomes: run.outcomes.map(({ condition, status, leadS, uncertainS, encounter }) => ({
          condition, status, leadS, uncertainS, encounter: { availableAt: encounter.availableAt, brakeAt: encounter.brakeAt },
        })),
        falseAlerts: run.falseAlerts.map((f) => ({ condition: f.condition })),
      }
    }),
  // The same journeys' seed in another synthetic world with another survey.
  other: ({ k, seed, count }) => {
    const inv = makeInventory(worldSeeds.inventory + 1000 * k)
    const sur = makeSurvey(inv, worldSeeds.survey + 1000 * k, worldSeeds.coverage + 1000 * k)
    const rs = range(0, count).map((i) => runTrial(makeScenario(inv, seed, i), inv, sur, ['D', 'E:100', 'S:100', 'N:100']))
    const pick = (x) => ({ timelyBlindCrossings: x.timelyBlindCrossings, falseAlerts: x.falseAlerts })
    return { world: k, scenarios: count, 'E-minus-D': pick(compare(rs, 'E:100', 'D')), 'E-minus-S': pick(compare(rs, 'E:100', 'S:100')), 'E-minus-N': pick(compare(rs, 'E:100', 'N:100')) }
  },
}
if (!isMainThread) parentPort.on('message', ({ id, name, input }) => parentPort.postMessage({ id, output: jobs[name](input) }))

function runAll(list) {
  return new Promise((resolve, reject) => {
    const outputs = Array(list.length)
    let next = 0
    let done = 0
    const pool = Array.from({ length: Math.min(workers, list.length) }, () => new Worker(new URL(import.meta.url)))
    const give = (w) => {
      if (next < list.length) w.postMessage({ id: next, ...list[next++] })
    }
    for (const w of pool) {
      w.on('error', reject)
      w.on('message', ({ id, output }) => {
        outputs[id] = output
        if (++done === list.length) {
          for (const x of pool) x.terminate()
          resolve(outputs)
        } else give(w)
      })
      give(w)
    }
  })
}

// ------------------------------------------------------------------ one traversal in detail
function replayOne(seed, index, rider) {
  const s = makeScenario(inventory, seed, index)
  const j = s.journeys[rider]
  if (!j) throw Error('Rider must be 0, 1, 2 or 3')
  const o = observe(s, deliveries(s.scenario, true), j, inventory.parallel)
  const truth = truthOf(s, j, inventory)
  const sites = installed(survey, s.day, 100, j.knowsWithdrawals)
  const { startM, dir, kph, accuracy, wet, startAt } = j.rider
  console.log(`${s.id} rider ${rider} (${j.role}), study day ${s.day}: from ${startM} m, direction ${dir}, ${kph} km/h, accuracy ${accuracy} m, ${wet ? 'wet' : 'dry'}${j.onParallel ? ', on the parallel road where there is one' : ''}`)
  console.log('Installed records:', sites.map((r) => `${r.siteId} ${r.fromM}-${r.toM} m dir ${r.direction} ${r.state}`).join('; '))
  const result = runTrial(s, inventory, survey)
  console.log('\nEncounters')
  console.table(result.encounters.filter((e) => e.rider === rider).map((e) => ({
    hazard: e.hazard, kind: e.kind, m: truth.places.find((p) => p.id === e.hazard).m, record: e.gap,
    'brake at s': e.brakeAtMs === null ? 'unavailable' : Math.round((e.brakeAtMs - startAt) / 100) / 10,
    ...Object.fromEntries(['D', 'E:100', 'S:100', 'N:100', 'D2', 'E2:100', 'S2:100', 'N2:100'].map((a) => [a, e.outcome[a] + (e.firstMs[a] === undefined ? '' : ` @${(e.firstMs[a] - startAt) / 1000}s`)])),
  })))
  for (const key of ['D', 'E:100', 'S:100', 'N:100', 'D2', 'E2:100', 'S2:100', 'N2:100']) {
    const { arm, link } = armOf[key]
    console.log(`\n${key}  [s from start, true m] what is shown -> how it is scored; * starts an alert`)
    const locked = new Map()
    let last = ''
    decide(o, arm, link, arm === 'D' ? [] : sites).forEach((x, i) => {
      const said = x.claims.map((c) => {
        const v = verdict(c, truth, i, c.keys.map((k) => locked.get(k)).find(Boolean))
        if ('truth' in v) for (const k of c.keys) if (!locked.has(k)) locked.set(k, v.truth)
        return `${c.keys.join(' + ')} -> ${'truth' in v ? `right (${v.truth})` : v.wrong}`
      })
      const line = said.join(' | ') || `nothing (group: ${x.community.reason}${arm === 'E' ? `, review: ${x.site.reason}` : ''})`
      if (line !== last || x.announced.length) console.log(`  ${String(i).padStart(3)} s ${String(Math.round(truth.m[i])).padStart(5)} m  ${line}${x.announced.length ? ` * ${x.announced.join(', ')}` : ''}`)
      last = line
    })
  }
}

// ------------------------------------------------------------------ the run
const sources = [
  'src/crossing.ts', 'src/approach.ts', 'src/effectiveness.ts', 'src/presets.ts', 'src/evaluate/crossing.ts',
  'src/evaluate/crossingWorld.ts', 'src/evaluate/crossingTrial.ts', 'src/evaluate/crossingStats.ts', 'scripts/crossing-evaluation.mjs',
]
const sha = (file) => createHash('sha256').update(readFileSync(new URL(`../${file}`, import.meta.url))).digest('hex').slice(0, 16)
const add = (xs, f) => xs.reduce((n, x) => n + f(x), 0)

async function main(mode) {
  const t0 = Date.now()
  const seeds = mode === 'held-out' ? heldOut : [tuningSeed]
  const count = mode === 'quick' ? 40 : perSeed
  const trials = seeds.flatMap((seed) =>
    range(0, Math.ceil(count / chunk)).map((c) => ({ name: 'trial', input: { seed, from: c * chunk, to: Math.min(count, (c + 1) * chunk) } })))
  const lockedCount = mode === 'held-out' ? perSeed : 20
  const locks = lockedSeeds.map((seed) => ({ name: 'locked', input: { seed, count: lockedCount } }))
  const others = mode === 'quick' ? [] : range(1, otherWorlds + 1).map((k) => ({ name: 'other', input: { k, seed: seeds[0], count: otherScenarios } }))
  const slows = mode === 'quick' ? [] : range(0, perSeed / chunk).map((c) => ({ name: 'slow', input: { seed: seeds[0], from: c * chunk, to: (c + 1) * chunk } }))
  const outputs = await runAll([...trials, ...locks, ...others, ...slows])
  const results = outputs.slice(0, trials.length).flat()
  const locked = outputs.slice(trials.length, trials.length + locks.length).flat()
  const worlds = outputs.slice(trials.length + locks.length, trials.length + locks.length + others.length)
  const slowRuns = outputs.slice(trials.length + locks.length + others.length).flat()
  const slowBlind = slowRuns.flatMap((r) => r.encounters).filter((e) => e.kind === 'Blind crossing')
  const slowTraffic = {
    note: `The same rides of the first seed at ${100 * slowFactor}% of the speed. Connected phones, 100% assumed coverage. The receiver noise is new every second, which is hard on slow riders.`,
    scenarios: slowRuns.length,
    arms: Object.fromEntries(['D', 'E:100', 'S:100', 'N:100'].map((a) => [a[0], { timing: timing(slowBlind, a), alerts: burden(slowRuns, a) }])),
  }

  const parts = comparisons.map((c) => summariseComparison(results, c))
  const traversals = results.flatMap((r) => r.traversals)
  const reviewArms = armKeys.filter((a) => armOf[a].arm === 'E')
  const leaks = add(traversals, (t) => add(reviewArms, (a) => t.judged[a].leaks))
  const repeats = add(traversals, (t) => add(reviewArms, (a) => t.judged[a].repeats))
  const saved = JSON.parse(readFileSync(new URL('../docs/results/effectiveness.json', import.meta.url), 'utf8')).summary
  const unchanged = mode === 'held-out' ? JSON.stringify(summarise(locked)) === JSON.stringify(saved) : null
  const lockedCheck = {
    scenarios: locked.length,
    encounters: add(locked, (x) => x.encounters),
    firstWarningDiffers: add(locked, (x) => x.firstDiffers),
    scenariosWithOtherFalseAlertCount: add(locked, (x) => x.falseDiffers),
    [`savedSummaryOf${conditions.join('')}Reproduced`]: unchanged,
  }
  const mismatches = add(results, (r) => r.communityMismatches)
  const zero = add(results, (r) => r.zeroCoverageMismatches)
  const gate3 = parts.map((p) => {
    const off = p.recipient === 'disconnected' ? '2' : ''
    const against = (o) => {
      const x = p[`E${off}-minus-${o}${off}`]
      return { supportedInThisSimulation: x.supported, ...x.conditions }
    }
    return { comparison: p.id, [`E${off} against D${off}`]: against('D'), [`E${off} against S${off}`]: against('S'), [`E${off} against N${off}`]: against('N') }
  })
  const out = {
    metric: 'crossing-check',
    provenance: 'Synthetic world, survey and journeys generated by code. No real riders, phones, reviews or crossings. Measures warning timing and false alerts in a simulation, not crashes, behaviour or safety.',
    protocol: 'docs/Crossing-Protocol.md',
    command,
    replay: `${command} --replay <seed> <index> <rider>`,
    versions: { policy: policyVersion, world: worldVersion, trial: trialVersion, communityFixtures: fixtureVersion },
    sourceSha256: Object.fromEntries(sources.map((f) => [f, sha(f)])),
    seeds: { evaluation: seeds, scenariosPerSeed: count, tuning: tuningSeed, ...worldSeeds, bootstrap: statsSettings.bootstrapSeed, siteBootstrap: statsSettings.siteBootstrapSeed },
    scenarios: results.length,
    traversals: traversals.length,
    decisionsPerArm: add(results, (r) => r.ticks),
    encountersNotScored: Object.fromEntries([['lessThan500mRidden', 'short'], ['riderReallyOnTheParallelRoad', 'beside']].map(([name, k]) =>
      [name, { all: add(traversals, (t) => t[k].all), blindCrossings: add(traversals, (t) => t[k].blindCrossings) }])),
    arms: {
      D: 'Community warning only (unchanged policy)',
      E: 'D plus installed site reviews, decideCrossing()',
      S: 'D plus a static alert for the nearest valid record within 300 m. Same records as E',
      N: 'S with one direction check: the last fix against one at least 5 s older. Hidden once the place is reached',
      'D2, E2, S2, N2': 'The same on a phone that lost data at the cut and keeps its last snapshot',
    },
    assumptions: { world: worldAssumptions, participation: batchRanges, scoring: trialSettings, statistics: statsSettings },
    inventory,
    survey,
    comparisons: parts,
    zeroCoverage: { decisionsCompared: 2 * add(results, (r) => r.ticks), differencesBetweenEandD: zero },
    recordState: gapTable(results, 'E:100'),
    falseAlertsPerRecord: recordTable(results, survey, ['E:100', 'S:100', 'N:100']),
    perSeed: seeds.map((seed) => {
      const x = compare(results.filter((r) => r.seed === seed), 'E:100', 'D')
      return { seed, 'E-minus-D': { timelyBlindCrossings: x.timelyBlindCrossings, falseAlerts: x.falseAlerts } }
    }),
    otherWorlds: { note: 'Different inventory and survey, connected phones, 100% assumed coverage. Shows how much one fixed world matters.', seed: seeds[0], worlds },
    slowTraffic: mode === 'quick' ? null : slowTraffic,
    gates: {
      label: 'Internal engineering gates. Our own design choices, not a standard.',
      gate1_noLeaksNoRepeats: { decisionsUsingAnUnusableRecord: leaks, repeatedAlertsForOneMatchedApproach: repeats, arms: reviewArms, pass: leaks === 0 && repeats === 0 },
      gate2_communityUnchanged: {
        communityDecisionsDifferingFromD: mismatches, zeroCoverageDifferences: zero, locked: lockedCheck,
        pass: mismatches === 0 && zero === 0 && lockedCheck.firstWarningDiffers === 0 && lockedCheck.scenariosWithOtherFalseAlertCount === 0 && unchanged !== false,
      },
      gate3_improvement: gate3,
      gate4: 'Even a full pass would only justify proposing a small controlled pilot. The feature stays a rehearsal.',
    },
    failedExamples: failures(results).map((x) => ({ ...x, replay: `${command} --replay ${x.seed} ${x.index} ${x.rider}` })),
  }

  const summary = {
    ...Object.fromEntries(['metric', 'provenance', 'protocol', 'command', 'versions', 'seeds', 'scenarios', 'traversals', 'encountersNotScored', 'arms', 'slowTraffic'].map((k) => [k, out[k]])),
    comparisons: parts.map((p) => ({
      ...p,
      timing: { blindCrossings: p.timing.blindCrossings, reviewedSites: p.timing.reviewedSites, unreviewedSites: p.timing.unreviewedSites, otherHazards: p.timing.otherHazards },
    })),
    gates: out.gates,
    failedExamples: out.failedExamples,
  }
  if (mode === 'held-out') {
    writeFileSync('docs/results/crossing-evaluation.json', `${JSON.stringify(out, null, 1)}\n`)
    writeFileSync('src/data/crossing-evaluation.json', `${JSON.stringify(summary, null, 1)}\n`)
  }

  for (const p of parts) {
    console.log(`\n${p.id}: ${p.recipient} phone, assumed coverage ${p.assumedCoveragePercent}% of the survey's records`)
    console.table(Object.fromEntries(Object.keys(p.alerts).map((a) => {
      const t = p.timing.blindCrossings[a]
      const b = p.alerts[a]
      return [a, {
        'blind crossings': t.eligible, timely: t.timely, late: t.late, missed: t.missed, 'timely %': t.timelyPer100,
        'at braking': t.timelyAndStillShownAtBraking,
        'timely reviewed': `${p.timing.reviewedSites[a].timely}/${p.timing.reviewedSites[a].eligible}`,
        'median lead s': t.medianLeadS, 'p10 s': t.p10LeadS, early: t.impracticallyEarly, abstained: t.abstained,
        'other timely': `${p.timing.otherHazards[a].timely}/${p.timing.otherHazards[a].eligible}`,
        'alerts/100': b.alertsPer100Traversals, false: b.falseAlerts, 'false/100': b.falsePer100Traversals, duplicated: b.duplicated,
      }]
    })))
    for (const [name, x] of Object.entries(p)) if (name.includes('-minus-')) {
      const f = (v) => `${v.estimate} [${v.low}, ${v.high}]`
      console.log(`  ${name}: timely blind crossings ${f(x.timelyBlindCrossings)} pp (by site ${f(x.timelyBlindCrossingsBySite)}), false alerts ${f(x.falseAlerts)} per 100 traversals, other hazards lost ${x.timelyOtherHazardsLost}, supported: ${x.supported}`)
    }
  }
  console.log('\nFalse alerts of E:100 from reviews:', parts[0].alerts.E.falseFromReviews, 'by kind:', parts[0].alerts.E.falseByKind)
  if (slowRuns.length) {
    console.log('\nSlow traffic')
    console.table(Object.fromEntries(Object.entries(slowTraffic.arms).map(([a, x]) => [a, { eligible: x.timing.eligible, timely: x.timing.timely, 'timely %': x.timing.timelyPer100, false: x.alerts.falseAlerts, 'false/100': x.alerts.falsePer100Traversals, 'wrong direction': x.alerts.falseByKind['wrong-direction'] }])))
  }
  console.log('Not scored:', out.encountersNotScored)
  console.log('\nE by state of the record')
  console.table(out.recordState)
  console.log('False alerts by record')
  console.table(out.falseAlertsPerRecord.map(({ falseAlerts, ...x }) => ({ ...x, ...falseAlerts })))
  if (worlds.length) {
    console.log('Other synthetic worlds')
    console.table(worlds.map((w) => ({ world: w.world, 'E-D timely pp': w['E-minus-D'].timelyBlindCrossings.estimate, 'E-D false/100': w['E-minus-D'].falseAlerts.estimate, 'E-S timely pp': w['E-minus-S'].timelyBlindCrossings.estimate, 'E-S false/100': w['E-minus-S'].falseAlerts.estimate, 'E-N timely pp': w['E-minus-N'].timelyBlindCrossings.estimate, 'E-N false/100': w['E-minus-N'].falseAlerts.estimate })))
  }
  console.log('Internal engineering gates')
  console.dir(out.gates, { depth: 6 })
  console.table(failures(results))
  console.log(`${mode}: ${results.length} scenarios, ${traversals.length} traversals in ${Date.now() - t0} ms${mode === 'held-out' ? '' : '. Nothing was written.'}`)
}

if (isMainThread) {
  const args = process.argv.slice(2)
  const known = ['--quick', '--tuning', '--replay']
  const at = args.indexOf('--replay')
  if (args[0] && !known.includes(args[0])) {
    console.error(`Unknown option ${args[0]}. Use ${known.join(', ')} or nothing.`)
    process.exitCode = 1
  } else if (at >= 0) {
    const [seed, index, rider] = args.slice(at + 1).map(Number)
    if (![seed, index, rider].every((x) => Number.isSafeInteger(x) && x >= 0)) {
      console.error('Usage: --replay <seed> <index> <rider>')
      process.exitCode = 1
    } else replayOne(seed, index, rider)
  } else await main(args.includes('--quick') ? 'quick' : args.includes('--tuning') ? 'tuning' : 'held-out')
}

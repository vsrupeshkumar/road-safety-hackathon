// Trial 3: does a second person at the crossing remove the wrong alerts?
// Protocol, arms and gates: docs/Crossing-Protocol.md (declared before the run).
//
//   node --experimental-strip-types scripts/second-look.mjs            held-out worlds, writes the results
//   ... --tuning                 10 tuning worlds, writes nothing
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker } from 'node:worker_threads'
import { policyVersion } from '../src/crossing.ts'
import { lookSettings } from '../src/secondLook.ts'
import { burden, compare, statsSettings, timing } from '../src/evaluate/crossingStats.ts'
import { runTrial, trialVersion } from '../src/evaluate/crossingTrial.ts'
import { makeInventory, makeScenario, makeSurvey, worldAssumptions, worldSeeds, worldVersion } from '../src/evaluate/crossingWorld.ts'
import { dropAtRandom, lookAssumptions, release } from '../src/evaluate/secondLook.ts'

const version = 'second-look-trial/1'
const command = 'node --experimental-strip-types scripts/second-look.mjs'
const plans = {
  'held-out': { worlds: Array.from({ length: 40 }, (_, i) => 101 + i), scenarios: 30, seed: 20270301 },
  tuning: { worlds: Array.from({ length: 10 }, (_, i) => 901 + i), scenarios: 30, seed: 20261225 },
}
/** Arm name -> how the record list is made from the same first survey. */
const arms = {
  D: 'Community warning only (unchanged policy)',
  E1: 'D plus every record one person wrote, as in trial 2',
  E2: 'D plus the records that a second person confirmed. A later person copies the first answer in 25% of looks',
  E3: 'D plus the records on which two of up to three people agree. Same copying. This is the main arm',
  'E3-copy0': 'E3 when nobody copies',
  'E3-copy50': 'E3 when a later person copies in 50% of looks',
  R: 'D plus a random choice of first records, as many as E3 releases in the same world',
}
const lookSeed = (k) => 20270302 + 1000 * k

function world({ k, seed, scenarios }) {
  const inventory = makeInventory(worldSeeds.inventory + 1000 * k)
  const first = makeSurvey(inventory, worldSeeds.survey + 1000 * k, worldSeeds.coverage + 1000 * k)
  const make = (rule, copied) => release(inventory, first, rule, copied, lookSeed(k))
  const made = { E2: make('two', 0.25), E3: make('two-of-three', 0.25), 'E3-copy0': make('two-of-three', 0), 'E3-copy50': make('two-of-three', 0.5) }
  const surveys = { E1: first, ...Object.fromEntries(Object.entries(made).map(([a, x]) => [a, x.survey])), R: dropAtRandom(first, made.E3.released, lookSeed(k) + 1) }
  const all = { seed: k, index: 0, encounters: [], traversals: [], communityMismatches: 0, zeroCoverageMismatches: 0, ticks: 0 }
  for (let i = 0; i < scenarios; i++) {
    const s = makeScenario(inventory, seed + k, i)
    let base = null
    for (const [arm, survey] of Object.entries(surveys)) {
      const run = runTrial(s, inventory, survey, ['D', 'E:100'])
      all.communityMismatches += run.communityMismatches
      if (!base) {
        base = run
        all.ticks += run.ticks
      }
      // Same rides and same encounters for every arm. Only the record list differs.
      if (run.encounters.length !== base.encounters.length) throw Error('Encounters differ between arms')
      run.encounters.forEach((e, n) => {
        const to = base.encounters[n]
        for (const f of ['firstMs', 'outcome', 'abstained', 'shownAtBrake']) to[f][arm] = e[f]['E:100']
      })
      run.traversals.forEach((t, n) => {
        base.traversals[n].judged[arm] = t.judged['E:100']
      })
    }
    all.encounters.push(...base.encounters)
    all.traversals.push(...base.traversals)
  }
  const counts = ({ survey: _s, ...x }) => x
  return { result: all, looks: Object.fromEntries(Object.entries(made).map(([a, x]) => [a, counts(x)])) }
}
if (!isMainThread) parentPort.on('message', ({ id, input }) => parentPort.postMessage({ id, output: world(input) }))

function runAll(list) {
  return new Promise((resolve, reject) => {
    const outputs = Array(list.length)
    let next = 0
    let done = 0
    const pool = Array.from({ length: Math.max(1, Math.min(4, availableParallelism(), list.length)) }, () => new Worker(new URL(import.meta.url)))
    const give = (w) => {
      if (next < list.length) w.postMessage({ id: next, input: list[next++] })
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

const sources = [
  'src/secondLook.ts', 'src/evaluate/secondLook.ts', 'src/crossing.ts', 'src/evaluate/crossingWorld.ts',
  'src/evaluate/crossingTrial.ts', 'src/evaluate/crossingStats.ts', 'scripts/second-look.mjs',
]
const sha = (file) => createHash('sha256').update(readFileSync(new URL(`../${file}`, import.meta.url))).digest('hex').slice(0, 16)
const sum = (xs, f) => xs.reduce((n, x) => n + f(x), 0)

async function main(mode) {
  const t0 = Date.now()
  const plan = plans[mode]
  const outputs = await runAll(plan.worlds.map((k) => ({ k, seed: plan.seed, scenarios: plan.scenarios })))
  // One row per world: the bootstrap draws whole worlds, so it includes the luck of the survey.
  const results = outputs.map((o) => o.result)
  const blind = results.flatMap((r) => r.encounters).filter((e) => e.kind === 'Blind crossing')
  const names = Object.keys(arms)
  const versus = (a, b) => {
    const x = compare(results, a, b)
    return { timelyBlindCrossings: x.timelyBlindCrossings, falseAlerts: x.falseAlerts, otherHazardsLost: x.timelyOtherHazardsLost }
  }
  const differences = Object.fromEntries([['E1', 'D'], ['E2', 'D'], ['E3', 'D'], ['E2', 'E1'], ['E3', 'E1'], ['E3', 'R'], ['E3-copy0', 'E1'], ['E3-copy50', 'E1']]
    .map(([a, b]) => [`${a}-minus-${b}`, versus(a, b)]))
  const looks = Object.fromEntries(Object.keys(outputs[0].looks).map((a) => {
    const add = (f) => sum(outputs, (o) => o.looks[a][f])
    return [a, { firstRecords: add('first'), released: add('released'), correctedByLaterPeople: add('corrected'), visits: add('visits'), visitsPerFirstRecord: Math.round(100 * add('visits') / add('first')) / 100 }]
  }))
  const main3 = differences['E3-minus-E1']
  const out = {
    metric: 'second-look',
    provenance: 'Synthetic worlds, surveys, people and journeys generated by code. The mistake rates are assumptions. No real reviewer or crossing was involved.',
    protocol: 'docs/Crossing-Protocol.md',
    command,
    versions: { trial: version, rides: trialVersion, policy: policyVersion, world: worldVersion },
    sourceSha256: Object.fromEntries(sources.map((f) => [f, sha(f)])),
    worlds: plan.worlds.length, scenariosPerWorld: plan.scenarios, rideSeed: plan.seed, worldNumbers: plan.worlds,
    traversals: sum(results, (r) => r.traversals.length),
    arms,
    assumptions: { looks: lookAssumptions, rule: lookSettings, world: worldAssumptions, statistics: { ...statsSettings, unit: 'world' } },
    looks,
    results: Object.fromEntries(names.map((a) => [a, { timing: timing(blind, a), alerts: burden(results, a) }])),
    differences,
    communityMismatches: sum(results, (r) => r.communityMismatches),
    gates: {
      label: 'Declared before the run. Our own design choices, not a standard.',
      fewerWrongAlerts: { rule: 'E3 minus E1, wrong alerts per 100 rides: upper bound below 0', pass: main3.falseAlerts.high < 0 },
      warningsKept: { rule: 'E3 minus E1, timely blind crossings: lower bound at least -5 points', pass: main3.timelyBlindCrossings.low >= -5 },
      betterThanFewerRecords: { rule: 'E3 minus R, wrong alerts per 100 rides: upper bound below 0', pass: differences['E3-minus-R'].falseAlerts.high < 0 },
      oldLimit: { rule: 'E3 minus D, wrong alerts per 100 rides: upper bound at most 0.5 (gate 3 of trials 1 and 2)', pass: differences['E3-minus-D'].falseAlerts.high <= 0.5 },
    },
  }
  if (mode === 'held-out') {
    writeFileSync('docs/results/second-look.json', `${JSON.stringify(out, null, 1)}\n`)
    const { arms: _a, assumptions: _b, sourceSha256: _c, worldNumbers: _d, ...short } = out
    writeFileSync('src/data/second-look.json', `${JSON.stringify(short, null, 1)}\n`)
  }
  console.table(Object.fromEntries(names.map((a) => {
    const { timing: t, alerts: b } = out.results[a]
    return [a, { eligible: t.eligible, timely: t.timely, 'timely %': t.timelyPer100, false: b.falseAlerts, 'false/100': b.falsePer100Traversals, 'record wrong': b.falseFromReviews.recordWrong, 'record right': b.falseFromReviews.recordTrue }]
  })))
  console.table(looks)
  const f = (v) => `${v.estimate} [${v.low}, ${v.high}]`
  for (const [name, x] of Object.entries(differences)) console.log(`${name}: timely ${f(x.timelyBlindCrossings)} points, wrong alerts ${f(x.falseAlerts)} per 100 rides`)
  console.dir(out.gates, { depth: 4 })
  console.log(`${mode}: ${out.traversals} rides in ${plan.worlds.length} worlds, ${Date.now() - t0} ms${mode === 'held-out' ? '' : '. Nothing was written.'}`)
}
if (isMainThread) {
  const [option, ...rest] = process.argv.slice(2)
  if (rest.length || (option && option !== '--tuning')) {
    console.error('Use --tuning or nothing.')
    process.exitCode = 1
  } else await main(option ? 'tuning' : 'held-out')
}

// Where does condition D lose encounters? Post hoc, exploratory and read-only:
// nothing here changes a policy or writes a file.
// Usage: node --experimental-strip-types scripts/roadrelay-audit.mjs [--crossing] [--json]
//
// Each eligible encounter of the ORIGINAL locked batch is given to the FIRST row that
// applies, in the order below. The counts describe assumptions of the synthetic
// generator. They are not causal effects and not rates on a real road.
import { deliveries, runScenario, serverState } from '../src/effectiveness.ts'
import { fixtureVersion, generate, presets } from '../src/presets.ts'
import { liveSettings } from '../src/settings.ts'

const seeds = [20261219, 20261220, 20261221, 20261222, 20261223, 20261224]
const perSeed = 200
const pollMs = 5000
const lifetime = liveSettings.voteLifetimeMs
const quorum = liveSettings.quorum
const crossing = process.argv.includes('--crossing')
export const rows = [
  'Fewer than three reporting profiles in the scenario',
  'Fewer than three have observed by the deadline',
  'Even instant uploads give no poll with three fresh observations (segments ignored)',
  'Deliveries never give three fresh profiles together at a relevant poll (segments ignored)',
  'Enough delivered profiles, but no confirmed matching group visible in time',
  'Confirmed group visible in time, but no timely directional alert',
  'Timely',
]

const fresh = (observed, t) => observed <= t && observed > t - lifetime

function classify(s, rider, outcome, ds) {
  const { brakeAt, availableAt } = outcome.encounter
  const real = s.reports.filter((r) => r.hazard === outcome.encounter.hazard)
  const profiles = (xs) => new Set(xs.map((r) => r.profile)).size
  if (profiles(real) < quorum) return 0
  if (profiles(real.filter((r) => r.observedAt <= brakeAt)) < quorum) return 1
  // The client's last five-second poll at each one-second decision tick.
  const polls = new Set()
  for (let t = rider.startAt; t <= brakeAt; t += 1000)
    polls.add(Math.floor((t - rider.pollPhaseMs) / pollMs) * pollMs + rider.pollPhaseMs)
  const relevant = [...polls]
  if (!relevant.some((p) => profiles(real.filter((r) => fresh(r.observedAt, p))) >= quorum)) return 2
  const mine = ds.filter((d) => d.hazard === outcome.encounter.hazard)
  if (!relevant.some((p) => profiles(mine.filter((d) => d.receivedAt <= p && fresh(Math.min(d.at, d.receivedAt), p))) >= quorum))
    return 3
  if (availableAt === null || availableAt > brakeAt) return 4
  return outcome.status === 'timely' ? 6 : 5
}

function assertSingleHazard(s) {
  if (s.hazards.length !== 1) throw Error('This diagnostic is defined for single-hazard scenarios only.')
}

const all = Array(rows.length).fill(0)
const blind = Array(rows.length).fill(0)
const totals = { eligible: 0, confirmedByBrake: 0, timely: 0, missed: 0, late: 0, falseAlerts: 0 }
const leads = []
for (const seed of seeds)
  for (let i = 0; i < perSeed; i++) {
    const s = generate(seed, i)
    assertSingleHazard(s)
    const run = runScenario(s)
    const ds = deliveries(s, true)
    totals.falseAlerts += run.falseAlerts.filter((f) => f.condition === 'D').length
    for (const o of run.outcomes) {
      if (o.condition !== 'D' || o.status === 'not-eligible') continue
      totals.eligible++
      totals[o.status]++
      const { availableAt, brakeAt } = o.encounter
      if (availableAt !== null && availableAt <= brakeAt) totals.confirmedByBrake++
      if (o.status === 'timely') leads.push(o.leadS)
      const row = classify(s, s.riders.find((r) => r.id === o.encounter.rider), o, ds)
      all[row]++
      if (o.encounter.kind === 'Blind crossing') blind[row]++
    }
  }
const sum = (xs) => xs.reduce((a, b) => a + b, 0)
if (sum(all) !== totals.eligible) throw Error('Rows do not add up to the eligible encounters')
leads.sort((a, b) => a - b)
totals.medianLeadS = leads[Math.floor((leads.length - 1) / 2)]

// The controlled preset: only the third report's upload delay changes.
function p13(edit) {
  const s = structuredClone(presets.find((p) => p.id === 'p13-pedestrian-crossing'))
  edit(s)
  const r = runScenario(s)
  const o = r.outcomes.find((x) => x.condition === 'D')
  const ds = deliveries(s, true)
  const quorumAt = [...new Set(ds.map((d) => d.receivedAt))].find((t) => serverState(ds, t).some((g) => g.count >= quorum)) ?? null
  return {
    serverQuorumMs: quorumAt,
    clientFirstHasGroupMs: o.encounter.availableAt !== null && quorumAt !== null && o.encounter.availableAt >= s.riders[0].startAt ? o.encounter.availableAt : null,
    firstDirectionalMs: o.firstCorrectAt,
    brakeAtMs: o.encounter.brakeAt,
    leadS: o.leadS,
    status: o.status,
  }
}
const cases = [
  ['Two profiles only', p13((s) => s.reports.splice(2))],
  ['Third upload 2,000 ms (original)', p13(() => {})],
  ['Third upload 137,000 ms', p13((s) => { s.reports[2].uploadMs = 137000 })],
  ['Third upload 137,001 ms', p13((s) => { s.reports[2].uploadMs = 137001 })],
]

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ fixtureVersion, seeds, perSeed, totals, rows, all, blind, p13: Object.fromEntries(cases) }, null, 1))
} else if (crossing) {
  const s = (ms) => (ms === null ? 'none' : `${(ms / 1000).toFixed(3)} s`)
  console.log('p13 crossing, condition D. Only the third report changes. Scenario time.')
  console.table(cases.map(([name, c]) => ({ input: name, 'server quorum': s(c.serverQuorumMs), 'client has group': s(c.clientFirstHasGroupMs), 'first directional': s(c.firstDirectionalMs), 'modelled braking': s(c.brakeAtMs), 'lead s': c.leadS ?? 'missed' })))
} else {
  console.log(`Exploratory breakdown of condition D · ${seeds.length * perSeed} synthetic scenarios · ${fixtureVersion}`)
  console.table(rows.map((row, i) => ({ 'first failed condition or success': row, all: all[i], 'blind crossings': blind[i] })))
  console.log(totals)
  console.log(`Conditional timing ${totals.timely}/${totals.confirmedByBrake} = ${((100 * totals.timely) / totals.confirmedByBrake).toFixed(1)}%. Overall ${totals.timely}/${totals.eligible} = ${((100 * totals.timely) / totals.eligible).toFixed(1)}%.`)
  console.log(`First three rows: ${sum(all.slice(0, 3))} of ${totals.eligible - totals.timely} encounters that were not timely.`)
}

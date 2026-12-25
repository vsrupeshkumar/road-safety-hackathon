// A tiny consumer of the crossing decision. No React, browser, database, GPS permission,
// account or network. It feeds what one handset has seen to the same function as the app.
//
//   node --experimental-strip-types examples/crossing/consumer.mjs [observations.jsonl] [sites.json]
//
// One observation per line (JSON lines), or one JSON array:
//   { "nowMs": UTC ms, "fix": { "t", "m", "accuracy", "speed" } or null, "road": "matched" }
// m is metres along the mapped corridor. "community" may list confirmed group spots.
import { readFileSync } from 'node:fs'
import { corridorId, decideCrossing, initialState, reasonText, reviewErrors } from '../../src/crossing.ts'

const here = (name) => new URL(name, import.meta.url)
const [observations = here('observations.jsonl'), siteFile = here('sites.json')] = process.argv.slice(2)

try {
  const text = readFileSync(observations, 'utf8').trim()
  const seen = text.startsWith('[') ? JSON.parse(text) : text.split('\n').map((line) => JSON.parse(line))
  const { sites } = JSON.parse(readFileSync(siteFile, 'utf8'))
  for (const site of sites) {
    const errors = reviewErrors(site)
    if (errors.length) throw Error(`Site ${site?.siteId}: ${errors.join(', ')}`)
  }

  if (new Set(sites.map((s) => s.siteId)).size < sites.length) throw Error('Each site id may appear once')

  let state = initialState()
  for (const { nowMs, fix = null, road = 'ambiguous', community = [] } of seen) {
    // The policy keeps no hidden state. Pass back the state it returns.
    const { decision, next } = decideCrossing({ nowMs, fix, road, corridorId, community, sites }, state)
    state = next
    const advisory = decision.advisories.map((a) => `${a.text} (${a.source}, ${Math.round(a.gapM)} m)`).join(' ')
    console.log(new Date(nowMs).toISOString(), `[${decision.site.reason}, ${decision.community.reason}]`)
    console.log(`  ${advisory || `No advisory. ${reasonText[decision.site.reason]}`}${decision.announce.length ? ' ALERT' : ''}`)
  }
} catch (error) {
  console.error(`Cannot run: ${error.message}`)
  process.exitCode = 2
}

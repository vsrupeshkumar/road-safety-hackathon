// Replays and checks Crossing Check case files without the web app.
//
//   node --experimental-strip-types scripts/check-crossing.mjs run <case.json> [--json]
//   node --experimental-strip-types scripts/check-crossing.mjs verify <case.json|dir>... [--json]
//   node --experimental-strip-types scripts/check-crossing.mjs record <case.json> [--out <file>] [--write]
//   node --experimental-strip-types scripts/check-crossing.mjs edges <case.json> [--report <n>] [--json]
//
// Exit codes: 0 as expected, 1 the replay differs from the file, 2 the input or the
// command could not be used. Everything is computed from the inputs. The expected block
// is only compared with the result.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { crossingSettings, policyVersion, reasonText } from '../src/crossing.ts'
import { liveSettings } from '../src/settings.ts'
import { expectation, firstDifference, pollEdges, replay } from '../src/evaluate/crossing.ts'
import { caseLimits, exportCase, parseCase } from '../src/evaluate/crossingCase.ts'

const usage = `Usage: check-crossing.mjs <command>
  run <case.json> [--json]                       replay one case and explain it
  verify <case.json|dir>... [--json]             compare a fresh replay with "expected"
  record <case.json> [--out <file>] [--write]    print the case with a fresh "expected"
  edges <case.json> [--report <n>] [--json]      polls where 1 ms of upload delay matters`

class Unusable extends Error {}
const seconds = (ms) => (ms === null || ms === undefined ? 'none' : `${(ms / 1000).toFixed(3)} s`)
const print = (line = '') => process.stdout.write(`${line}\n`)
const json = (value) => print(JSON.stringify(value, null, 2))

function readText(file) {
  try {
    const info = statSync(file)
    if (info.isDirectory()) throw new Unusable(`${file}: this is a folder, not a case file`)
    if (info.size > caseLimits.maxBytes) throw new Unusable(`${file}: too-large. The limit is ${caseLimits.maxBytes / 1024} KB`)
    return readFileSync(file, 'utf8')
  } catch (error) {
    if (error instanceof Unusable) throw error
    throw new Unusable(`${file}: cannot be read (${error.code ?? error.message})`)
  }
}
function readCase(file, text = readText(file)) {
  const parsed = parseCase(text)
  if (!parsed.ok) throw new Unusable(`${file}: ${parsed.reason}. ${parsed.detail}`)
  return parsed.case
}

/** Splits argv into values and known options. Anything unknown is an error, not a guess. */
function options(argv, flags, valued = []) {
  const values = []
  const found = {}
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (flags.includes(a)) found[a.slice(2)] = true
    else if (valued.includes(a)) {
      if (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) throw new Unusable(`${a} needs a value`)
      found[a.slice(2)] = argv[++i]
    } else if (a.startsWith('--')) throw new Unusable(`Unknown option ${a}\n${usage}`)
    else values.push(a)
  }
  return { values, ...found }
}
const single = (values) => {
  if (values.length !== 1) throw new Unusable(`Give exactly one case file\n${usage}`)
  return values[0]
}

// ------------------------------------------------------------------ run
function result(c) {
  const r = replay(c)
  return {
    schema: 'roadrelay.crossing-result/1',
    caseId: c.id,
    configuration: { ...crossingSettings, quorum: liveSettings.quorum, voteLifetimeMs: liveSettings.voteLifetimeMs },
    ...expectation(r),
    arriveAtMs: r.any.arriveAtMs,
    peakCommunityCount: r.peakCommunityCount,
    announcements: r.frames.flatMap((f) => f.decision.announce.map((evidence) => ({ atMs: f.atMs, evidence }))),
  }
}
function run(argv) {
  const o = options(argv, ['--json'])
  const c = readCase(single(o.values))
  const r = result(c)
  if (o.json) return json(r)
  const cut = c.inputs.recipientOfflineFromMs
  print(`${c.id}, title in the file: "${c.title}"`)
  print(`Synthetic replay, ${policyVersion}. Phone data: ${cut === null ? 'connected' : `off from ${seconds(cut)}`}. Road match: ${c.inputs.road}.`)
  print()
  // One line per message. A step that only changes a reason code does not start a new one.
  const shown = []
  let last = null
  for (const s of [...r.steps, null]) {
    const same = s && last && s.text === last.text && s.evidence === last.evidence && s.siteId === last.siteId
    if (same) continue
    if (last) last.untilMs = s ? s.atMs : null
    last = s?.text ? { ...s } : null
    if (last) shown.push(last)
  }
  if (!shown.length) print('Rider sees: nothing. This does not mean the road is clear.')
  for (const s of shown) {
    const when = s.untilMs === null ? `from ${seconds(s.atMs)}` : `${seconds(s.atMs)} to ${seconds(s.untilMs)}`
    print(`Rider sees ${when}: "${s.text}" [${s.evidence}${s.evidence.includes('reviewed-site') ? `, ${s.siteId}` : ''}]`)
  }
  print(`Alerts started: ${r.announcements.map((a) => `${seconds(a.atMs)} ${a.evidence}`).join(', ') || 'none'}`)
  print()
  print(`Community reports on the phone, most at once: ${r.peakCommunityCount} of ${liveSettings.quorum} needed`)
  print(`Server quorum:           ${seconds(r.serverQuorumMs)}`)
  print(`Phone holds the group:   ${seconds(r.clientQuorumMs)}`)
  print(`First ahead, community:  ${seconds(r.communityFirstAheadMs)}`)
  print(`First ahead, review:     ${seconds(r.siteFirstAheadMs)}`)
  print(`Modelled braking point:  ${seconds(r.brakeAtMs)}`)
  print(`Margin before braking:   ${seconds(r.marginMs)}`)
  print(`Outcome:                 ${r.outcome}`)
  print()
  print('Steps (community reason, review reason):')
  for (const s of r.steps)
    print(`  ${seconds(s.atMs).padStart(10)}  ${s.community.padEnd(19)} ${s.site.padEnd(19)} ${reasonText[s.site]}`)
}

// ------------------------------------------------------------------ verify
function files(paths) {
  if (!paths.length) throw new Unusable(`Give at least one case file or folder\n${usage}`)
  return paths.flatMap((p) => {
    if (!existsSync(p) || !statSync(p).isDirectory()) return [p]
    const found = readdirSync(p).filter((f) => f.endsWith('.json')).sort()
    if (!found.length) throw new Unusable(`${p}: no .json case files in this folder`)
    return found.map((f) => join(p, f))
  })
}
function verifyOne(file) {
  try {
    const c = readCase(file)
    if (!c.expected) return { file, status: 'unusable', detail: `${file}: there is no "expected" block to check. Use record.` }
    const actual = expectation(replay(c))
    const difference = firstDifference(c.expected, actual)
    return difference ? { file, status: 'different', difference } : { file, status: 'same', outcome: actual.outcome }
  } catch (error) {
    if (error instanceof Unusable) return { file, status: 'unusable', detail: error.message }
    throw error
  }
}
function verify(argv) {
  const o = options(argv, ['--json'])
  const results = files(o.values).map(verifyOne)
  const count = (status) => results.filter((r) => r.status === status).length
  if (o.json) json({ policy: policyVersion, results })
  else {
    for (const r of results) {
      if (r.status === 'same') print(`ok         ${r.file} (${r.outcome})`)
      else if (r.status === 'unusable') print(`unusable   ${r.detail}`)
      else {
        const d = r.difference
        print(`different  ${r.file}`)
        print(`  first difference: ${d.atMs === null ? 'summary' : `decision at ${seconds(d.atMs)}`}, field ${d.field}`)
        print(`  expected ${JSON.stringify(d.expected)}`)
        print(`  replayed ${JSON.stringify(d.actual)}`)
      }
    }
    print(`${results.length} cases: ${count('same')} as expected, ${count('different')} different, ${count('unusable')} unusable`)
  }
  return count('unusable') ? 2 : count('different') ? 1 : 0
}

// ------------------------------------------------------------------ record
function record(argv) {
  const o = options(argv, ['--write'], ['--out'])
  const file = single(o.values)
  let text = readText(file)
  // The old expected block is dropped unread, so a case from an older policy can be refreshed.
  let old
  try {
    const { expected, ...inputs } = JSON.parse(text)
    old = expected
    text = JSON.stringify(inputs)
  } catch {
    // readCase reports the problem.
  }
  const c = readCase(file, text)
  const output = exportCase(c)
  if (!o.out && !o.write) return void process.stdout.write(output)
  const target = o.out ?? file
  if (existsSync(target) && !o.write) throw new Unusable(`${target}: this file exists. Add --write to replace it.`)
  try {
    writeFileSync(target, output, { flag: o.write ? 'w' : 'wx' })
  } catch (error) {
    throw new Unusable(`${target}: cannot be written (${error.code ?? error.message})`)
  }
  const changed = !old || JSON.stringify(old) !== JSON.stringify(parseCase(output).case.expected)
  print(`Wrote ${target}. ${old ? (changed ? 'The expected values changed. Review the diff.' : 'The expected values are the same.') : 'Expected values added.'}`)
}

// ------------------------------------------------------------------ edges
function edges(argv) {
  const o = options(argv, ['--json'], ['--report'])
  const c = readCase(single(o.values))
  const n = Number(o.report ?? 3)
  if (!Number.isSafeInteger(n) || n < 1) throw new Unusable('--report needs a whole number from 1')
  if (!c.inputs.reports[n - 1]) throw new Unusable(`This case has ${c.inputs.reports.length} reports, so there is no report ${n}`)
  const side = ({ uploadMs, replay: r }) => ({
    uploadMs, serverQuorumMs: r.serverQuorumMs, clientQuorumMs: r.clientQuorumMs,
    firstAheadMs: r.community.firstAheadMs, brakeAtMs: r.community.brakeAtMs,
    marginMs: r.community.marginMs, outcome: r.community.outcome,
  })
  const found = pollEdges(c, n - 1).map((e) => ({ pollMs: e.pollMs, onTime: side(e.onTime), oneMsLater: side(e.oneMsLater) }))
  if (o.json) return json({ policy: policyVersion, caseId: c.id, report: n, edges: found })
  print(`${c.id}: report ${n}, community warnings only. Constructed test, not a claim about real networks.`)
  if (!found.length) print('No poll changes the outcome.')
  for (const e of found) {
    print(`Poll at ${seconds(e.pollMs)}`)
    for (const s of [e.onTime, e.oneMsLater])
      print(`  upload ${s.uploadMs} ms: server ${seconds(s.serverQuorumMs)}, phone ${seconds(s.clientQuorumMs)}, first ahead ${seconds(s.firstAheadMs)}, margin ${seconds(s.marginMs)}, ${s.outcome}`)
  }
}

// A reader that stops early, such as head, is not a problem. A full disk is.
process.stdout.on('error', (error) => {
  if (error.code !== 'EPIPE') process.stderr.write(`Output cannot be written (${error.code})\n`)
  process.exit(error.code === 'EPIPE' ? 0 : 2)
})

const [command, ...rest] = process.argv.slice(2)
const commands = { run, verify, record, edges }
try {
  if (command === '--help' || command === 'help') print(usage)
  else if (!Object.hasOwn(commands, command ?? '')) throw new Unusable(usage)
  else process.exitCode = commands[command](rest) ?? 0
} catch (error) {
  // An internal error must not look like a changed result, so it is never exit code 1.
  process.stderr.write(`${error instanceof Unusable ? error.message : error.stack}\n`)
  process.exitCode = 2
}

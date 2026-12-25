// The command line: exit codes, recomputed results and safe writes. Runs the real script.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const fixtures = join(root, 'examples/crossing/fixtures')
const fixture = (name) => join(fixtures, `${name}.json`)
const node = (...args) => {
  const r = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', ...args], { cwd: root, encoding: 'utf8' })
  return { code: r.status, out: r.stdout, err: r.stderr }
}
const cli = (...args) => node('scripts/check-crossing.mjs', ...args)
let dir
before(() => {
  dir = mkdtempSync(join(tmpdir(), 'crossing-'))
})
after(() => rmSync(dir, { recursive: true, force: true }))
/** A changed copy of a fixture. */
const altered = (name, edit, as = 'altered.json') => {
  const c = JSON.parse(readFileSync(fixture(name), 'utf8'))
  edit(c)
  const file = join(dir, as)
  writeFileSync(file, JSON.stringify(c))
  return file
}

test('verify passes all bundled fixtures with exit code 0', () => {
  const r = cli('verify', fixtures)
  assert.equal(r.code, 0, r.out + r.err)
  assert.match(r.out, /21 cases: 21 as expected, 0 different, 0 unusable/)
})

test('run explains a case, and --json gives the same facts', () => {
  const r = cli('run', fixture('two-reports-review-offline'))
  assert.equal(r.code, 0)
  assert.match(r.out, /Rider sees 271\.000 s to 322\.000 s: "Blind crossing ahead\. View may be blocked\." \[reviewed-site, demo-crossing-3900\]/)
  assert.match(r.out, /most at once: 2 of 3 needed/)
  const j = JSON.parse(cli('run', fixture('third-report-2000ms'), '--json').out)
  assert.deepEqual([j.schema, j.policy, j.serverQuorumMs, j.clientQuorumMs, j.communityFirstAheadMs, j.outcome], ['roadrelay.crossing-result/1', 'crossing-policy/2', 182000, 240000, 274000, 'timely'])
  assert.deepEqual(j.announcements, [{ atMs: 274000, evidence: 'community' }])
  assert.equal(j.configuration.quorum, 3)
  const quiet = cli('run', fixture('reverse-approach')).out
  assert.match(quiet, /Rider sees: nothing\. This does not mean the road is clear\./)
})

test('changing an input changes the output and fails verification', () => {
  const file = altered('two-reports-review-offline', (c) => (c.inputs.sites[0].state = 'withdrawn'))
  assert.match(cli('run', file).out, /Rider sees: nothing/)
  const r = cli('verify', file)
  assert.equal(r.code, 1)
  assert.match(r.out, /first difference: decision at 271\.000 s, field site\n {2}expected "site-ahead"\n {2}replayed "review-withdrawn"/)
})

test('an altered expectation reports the first decision that differs', () => {
  const file = altered('both-sources', (c) => {
    c.expected.steps[3].evidence = 'community'
    c.expected.steps[4].site = 'passed'
    c.expected.outcome = 'late'
  })
  const r = cli('verify', fixtures, file, '--json')
  assert.equal(r.code, 1)
  const different = JSON.parse(r.out).results.filter((x) => x.status !== 'same')
  assert.deepEqual(different.map((x) => x.difference), [{ atMs: 274000, field: 'evidence', expected: 'community', actual: 'community+reviewed-site' }])
})

test('a reader that stops early is fine, and a full disk is never a changed result', () => {
  const sh = (command) => spawnSync('bash', ['-c', `set -o pipefail; ${command}`], { encoding: 'utf8', cwd: root })
  const node = `"${process.execPath}" --no-warnings --experimental-strip-types scripts/check-crossing.mjs`
  assert.equal(sh(`${node} verify examples/crossing/fixtures | head -c 5; exit \${PIPESTATUS[0]}`).status, 0)
  if (existsSync('/dev/full')) assert.equal(sh(`${node} verify examples/crossing/fixtures > /dev/full`).status, 2)
})

test('unusable input and commands exit with 2', () => {
  const broken = join(dir, 'broken.json')
  writeFileSync(broken, '{"schema":')
  const empty = join(dir, 'empty')
  mkdirSync(empty)
  const none = altered('both-sources', (c) => delete c.expected, 'none.json')
  const far = altered('both-sources', (c) => (c.inputs.rider.kph = 5000), 'far.json')
  for (const args of [
    [], ['nope'], ['constructor'], ['run'], ['run', broken], ['run', far], ['run', dir], ['run', 'missing.json'], ['run', fixture('both-sources'), '--jsn'],
    ['verify'], ['verify', broken], ['verify', empty], ['verify', none], ['verify', 'package.json'], ['edges', fixture('both-sources'), '--report', '0'],
    ['edges', fixture('both-sources'), '--report'], ['record', broken],
  ]) {
    const r = cli(...args)
    assert.equal(r.code, 2, `${args.join(' ')}: ${r.out}${r.err}`)
    assert.ok((r.out + r.err).trim().length > 0)
    assert.doesNotMatch(r.err, /\n {4}at /, 'no stack trace')
  }
  // One good and one broken file: the broken one must not be hidden.
  assert.equal(cli('verify', fixture('both-sources'), broken).code, 2)
})

test('record refreshes the expected values and never overwrites by accident', () => {
  const file = altered('both-sources', (c) => {
    c.inputs.sites = []
    c.expected = { from: 'an older policy' }
  }, 'mine.json')
  const before = readFileSync(file, 'utf8')
  const printed = cli('record', file)
  assert.equal(printed.code, 0)
  assert.equal(JSON.parse(printed.out).expected.communityFirstAheadMs, 274000)
  assert.equal(readFileSync(file, 'utf8'), before)
  const out = join(dir, 'new.json')
  assert.equal(cli('record', file, '--out', out).code, 0)
  assert.equal(readFileSync(out, 'utf8'), printed.out)
  assert.equal(cli('verify', out).code, 0)
  const again = cli('record', fixture('both-sources'), '--out', out)
  assert.equal(again.code, 2)
  assert.match(again.err, /Add --write/)
  assert.equal(readFileSync(out, 'utf8'), printed.out)
  assert.equal(cli('record', file, '--write').code, 0)
  assert.equal(cli('verify', file).code, 0)
  // Recording a bundled fixture again gives the same bytes.
  const copy = join(dir, 'copy.json')
  copyFileSync(fixture('second-crossing'), copy)
  assert.match(cli('record', copy, '--write').out, /are the same/)
  assert.equal(readFileSync(copy, 'utf8'), readFileSync(fixture('second-crossing'), 'utf8'))
})

test('edges prints both sides of the poll', () => {
  const r = cli('edges', fixture('third-report-2000ms'))
  assert.equal(r.code, 0)
  assert.match(r.out, /upload 137000 ms: .*margin 4\.820 s, timely/)
  assert.match(r.out, /upload 137001 ms: server 317\.001 s, phone 322\.000 s, first ahead none, margin none, missed/)
})

test('the example consumer runs without the app and accepts another site as data', () => {
  const r = node('examples/crossing/consumer.mjs')
  assert.equal(r.code, 0, r.err)
  assert.equal(r.out.match(/ALERT/g).length, 1)
  for (const reason of ['beyond-horizon', 'site-ahead', 'road-ambiguous', 'gps-stale', 'gps-coarse']) assert.match(r.out, new RegExp(`\\[${reason}, `))
  const sites = JSON.parse(readFileSync(join(root, 'examples/crossing/sites.json'), 'utf8'))
  sites.sites.pop()
  const file = join(dir, 'sites.json')
  writeFileSync(file, JSON.stringify(sites))
  assert.doesNotMatch(node('examples/crossing/consumer.mjs', join(root, 'examples/crossing/observations.jsonl'), file).out, /ALERT/)
  sites.sites[0].toM = 1
  writeFileSync(file, JSON.stringify(sites))
  assert.equal(node('examples/crossing/consumer.mjs', join(root, 'examples/crossing/observations.jsonl'), file).code, 2)
})

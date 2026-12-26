import assert from 'node:assert/strict'
import test from 'node:test'
import { prioritize, record } from '../src/approach.ts'
import { listen, silent, testRide, testRideAt, words } from '../src/liveVoice.ts'
import { languages, riderText } from '../src/preferences.ts'
import { chooseVoice } from '../src/speaker.ts'

const pothole = { key: '56-Pothole', m: 2825, kind: 'Pothole' }
const base = { offRoad: false, dir: 1, speed: 10, reportsAge: null }
/** Feeds one input a second and returns every line with its second. */
function run(inputs) {
  let memory = silent
  const said = []
  inputs.forEach((x, i) => {
    const r = listen(memory, { ...base, now: i * 1000, fixAt: i * 1000, m: 0, ...x })
    memory = r.memory
    if (r.say) said.push({ second: i, ...r.say })
  })
  return said
}
const seconds = (n, f) => Array.from({ length: n }, (_, i) => f(i))

test('a confirmed hazard ahead is spoken at 400, 200 and 100 m, once each', () => {
  const said = run(seconds(60, (i) => ({ m: 2300 + i * 10, ahead: i < 52 ? pothole : undefined })))
  assert.deepEqual(
    said.map((s) => [s.kind, s.metres, s.last]),
    [
      ['hazard', 400, false],
      ['hazard', 200, false],
      ['hazard', 100, true],
    ],
  )
})

test('a late start does not say 250 m and 200 m back to back, but always says 100 m', () => {
  const said = run(seconds(20, (i) => ({ m: 2575 + i * 10, ahead: i < 20 ? pothole : undefined })))
  assert.deepEqual(
    said.map((s) => s.metres),
    [250, 100],
  )
})

test('no direction, no line: an uncertain phone does not guess', () => {
  assert.deepEqual(run(seconds(20, (i) => ({ dir: 0, m: 2700 + i, ahead: undefined }))), [])
})

test('a fix that is too old is never used to speak a distance', () => {
  assert.deepEqual(run([{ now: 10000, fixAt: 6000, m: 2700, ahead: pothole }]), [])
})

test('the same hazard on a segment edge is not spoken twice, the next lap is', () => {
  const twin = { ...pothole, key: '57-Pothole', m: 2875 }
  const said = run([
    { m: 2730, ahead: pothole },
    { m: 2780, ahead: twin },
    { m: 3600 },
    { m: 2730, ahead: pothole },
  ])
  assert.deepEqual(
    said.map((s) => s.second),
    [0, 3],
  )
})

test('a moving rider is told when GPS is lost and when it is back, once each', () => {
  const said = run(
    seconds(40, (i) => ({ m: 1000 + i * 10, fixAt: i >= 10 && i < 25 ? 9000 : i * 1000 })),
  )
  assert.deepEqual(
    said.map((s) => [s.kind, s.second]),
    [
      ['gps-lost', 17],
      ['gps-back', 27],
    ],
  )
})

test('a parked phone whose fixes stop stays quiet', () => {
  const lost = (speed) =>
    run(seconds(40, (i) => ({ dir: 0, speed, m: 1000, fixAt: i >= 10 ? 9000 : i * 1000 })))
  assert.deepEqual(lost(0), [])
  assert.deepEqual(lost(null), [])
})

test('weak GPS that hides the direction still counts as moving', () => {
  const said = run(
    seconds(30, (i) => ({ dir: 0, speed: 9, m: 1000 + i * 9, fixAt: i >= 10 ? 9000 : i * 1000 })),
  )
  assert.equal(said[0].kind, 'gps-lost')
})

test('leaving the pilot road and losing the group are said once', () => {
  const left = run(
    seconds(30, (i) => ({ m: 1000 + i * 10, fixAt: i < 5 ? i * 1000 : null, offRoad: i >= 5 })),
  )
  assert.deepEqual(
    left.map((s) => s.kind),
    ['left-road'],
  )
  const old = run(seconds(30, (i) => ({ m: 1000 + i * 10, reportsAge: 880000 + i * 1000 })))
  assert.deepEqual(
    old.map((s) => s.kind),
    ['reports-old'],
  )
})

test('every language has every line, with the distance, and never says the road is clear', () => {
  for (const [lang] of languages) {
    assert.deepEqual(Object.keys(riderText[lang]), Object.keys(riderText.en))
    for (const kind of ['gps-lost', 'gps-back', 'left-road', 'reports-old']) {
      const line = words({ kind }, lang)
      assert.ok(line.length > 10)
      assert.ok(!line.includes(riderText[lang].clear))
      if (lang !== 'en') assert.notEqual(line, words({ kind }, 'en'))
    }
    for (const hazard of ['Pothole', 'Blind crossing', 'Loose gravel'])
      assert.match(words({ kind: 'hazard', hazard, metres: 200, last: false }, lang), /200/)
  }
  assert.equal(
    words({ kind: 'hazard', hazard: 'Pothole', metres: 100, last: true }, 'en'),
    'Pothole ahead, about 100 metres. Slow down.',
  )
})

test('the test ride goes through the real direction code and says the expected five lines', () => {
  let track = []
  const said = run(
    seconds(testRide.seconds, (i) => {
      const m = testRideAt(i)
      if (m !== null) track = record(track, { t: i * 1000, m, accuracy: 8, speed: 11 })
      const t = i * 1000
      const w = prioritize([{ ...testRide.hazard, confirmed: true }], track, t)
      return { m: w.m, dir: w.dir, speed: 11, ahead: w.ahead, fixAt: track.at(-1).t }
    }),
  )
  assert.deepEqual(
    said.map((s) => s.kind),
    ['hazard', 'hazard', 'hazard', 'gps-lost', 'gps-back'],
  )
})

test('a voice stored on the phone beats one that needs data, and English covers a gap', () => {
  const v = (lang, localService) => ({ lang, localService })
  const phone = [v('en-US', true), v('hi-IN', false), v('hi_IN', true), v('ta-IN', false)]
  assert.deepEqual(chooseVoice(phone, 'hi').check, { state: 'offline', lang: 'hi' })
  assert.equal(chooseVoice(phone, 'hi').voice, phone[2])
  assert.deepEqual(chooseVoice(phone, 'ta').check, { state: 'needs-data', lang: 'ta' })
  assert.deepEqual(chooseVoice(phone, 'or').check, { state: 'english', lang: 'en' })
  assert.deepEqual(chooseVoice([], 'ta').check, { state: 'unknown', lang: 'ta' })
  assert.deepEqual(chooseVoice([v('fr-FR', true)], 'ta').check, { state: 'none', lang: 'ta' })
})

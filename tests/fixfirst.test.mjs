import assert from 'node:assert/strict'
import test from 'node:test'
import { claim, cleanPass, overdue, reconcile, scorecard, send, statusOf } from '../src/cases.ts'
import { bandOf, csv, cityMessage, geojson, isNight, rank } from '../src/fixfirst.ts'

const now = Date.UTC(2026, 11, 20, 6, 0)
const spot = (kind, m, count, confirmed = true, last = now) => ({
  key: `${kind}-${Math.floor(m / 50)}`,
  kind,
  m,
  count,
  confirmed,
  last,
})
const day = { night: false, wet: false }

test('danger is severity times exposure times conditions, and only confirmed hazards rank', () => {
  const list = rank(
    [
      spot('Pothole', 1000, 3),
      spot('Blind crossing', 2000, 3),
      spot('Loose gravel', 500, 6),
      spot('Pothole', 900, 2, false),
    ],
    day,
  )
  assert.deepEqual(
    list.map((x) => [x.hazard.kind, x.score]),
    [
      ['Loose gravel', 4], // ties break by distance along the route
      ['Blind crossing', 4],
      ['Pothole', 3],
    ],
  )
  assert.equal(rank([spot('Pothole', 1000, 3)], { night: true, wet: true })[0].score, 6.3)
  assert.equal(rank([spot('Pothole', 1000, 30)], day)[0].parts.exposure, 2, 'exposure is capped')
})

test('bands and night hours follow the stated thresholds', () => {
  assert.deepEqual([2.9, 3, 5.9, 6].map(bandOf), ['Low', 'Medium', 'Medium', 'High'])
  assert.equal(isNight(Date.UTC(2026, 11, 20, 13, 0)), true) // 18:30 IST
  assert.equal(isNight(Date.UTC(2026, 11, 20, 6, 0)), false) // 11:30 IST
})

test('the feed carries real coordinates, case status and the simulation notice', () => {
  const list = rank([spot('Pothole', 1000, 4)], day)
  const feed = geojson(list, now, () => 'Sent')
  assert.equal(feed.features.length, 1)
  const [lon, lat] = feed.features[0].geometry.coordinates
  assert.ok(lat > 20.2 && lat < 20.4 && lon > 85.7 && lon < 85.9)
  assert.equal(feed.features[0].properties.status, 'Sent')
  assert.match(feed.properties.source, /simulation/i)
  const lines = csv(list, () => 'Sent')
    .trim()
    .split('\n')
  assert.equal(lines.length, 2)
  assert.equal(lines[0].split(',').length, lines[1].split(',').length)
  assert.match(cityMessage(list[0]), /simulated data/)
})

test('spreadsheet formulas in a cell are defused', () => {
  const list = rank([spot('Pothole', 1000, 4)], day)
  list[0].agency = '=HYPERLINK("http://x")'
  assert.match(
    csv(list, () => 'Open'),
    /"'=HYPERLINK/,
  )
})

test('a repair is verified only by three distinct clean passes after the claim', () => {
  let c = send({}, 'k', now)
  assert.equal(statusOf(c, 'k'), 'Sent')
  c = cleanPass(c, 'k', 1, now + 1)
  assert.equal(c.k.passes.length, 0, 'no claim yet, no proof')
  c = claim(c, 'k', now + 10)
  c = cleanPass(c, 'k', 7, now + 5)
  assert.equal(c.k.passes.length, 0, 'a pass before the claim does not count')
  c = cleanPass(c, 'k', 7, now + 20)
  c = cleanPass(c, 'k', 7, now + 30)
  assert.equal(c.k.passes.length, 1, 'the same rider counts once')
  c = cleanPass(c, 'k', 8, now + 40)
  assert.equal(statusOf(c, 'k'), 'Repair claimed')
  c = cleanPass(c, 'k', 9, now + 50)
  assert.equal(statusOf(c, 'k'), 'Verified fixed')
  assert.equal(c.k.closedAt, now + 50)
})

test('a new report after a claim or a closure reopens the case', () => {
  let c = claim(send({}, 'k', now), 'k', now + 10)
  assert.equal(
    statusOf(
      reconcile(
        c,
        [spot('Pothole', 1000, 3, true, now + 5)].map((s) => ({ ...s, key: 'k' })),
        now + 99,
      ),
      'k',
    ),
    'Repair claimed',
  )
  const again = [{ ...spot('Pothole', 1000, 3, true, now + 500), key: 'k' }]
  assert.equal(statusOf(reconcile(c, again, now + 600), 'k'), 'Reopened')
  for (const r of [1, 2, 3]) c = cleanPass(c, 'k', r, now + 100 + r)
  assert.equal(statusOf(c, 'k'), 'Verified fixed')
  assert.equal(statusOf(reconcile(c, again, now + 600), 'k'), 'Reopened')
})

test('deadlines follow the band and escalate with lateness', () => {
  const dayMs = 86400000
  const info = { kind: 'Pothole', m: 1000, band: 'High', score: 6, riders: 4 }
  const c = send({}, 'k', now, info).k
  assert.deepEqual(overdue(c, 'High', now + 6 * dayMs), { level: 0, days: 0 })
  assert.deepEqual(overdue(c, 'High', now + 9 * dayMs), { level: 1, days: 2 })
  assert.equal(overdue(c, 'High', now + 20 * dayMs).level, 2)
  assert.equal(overdue(c, 'Low', now + 20 * dayMs).level, 0, 'low band has 30 days')
  const sent = send({}, 'k', now, info)
  assert.deepEqual(scorecard(sent, ['k'], now + 9 * dayMs), {
    open: 1,
    overdue: 1,
    fixed: 0,
    reopened: 0,
  })
  assert.deepEqual(scorecard({}, ['a', 'b'], now), { open: 2, overdue: 0, fixed: 0, reopened: 0 })
  let done = claim(sent, 'k', now + 10)
  for (const r of [1, 2, 3]) done = cleanPass(done, 'k', r, now + 20 + r)
  assert.deepEqual(scorecard(done, [], now + 9 * dayMs), {
    open: 0,
    overdue: 0,
    fixed: 1,
    reopened: 0,
  })
})

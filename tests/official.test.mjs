import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  checkDownload,
  parseCities,
  parseRoadUsers,
  parseStates,
  parseTimeBands,
  sumYears,
} from '../scripts/data/parse.mjs'

const states = [
  '  1       Andhra Pradesh            19,509       21,556       21,249       19,949       19,557         -392        -2.0          7        7        9',
  '  1                   2               3            4            5            6            7            8          9         10       11       12',
  '          Andaman &',
  ' 29                                       141          115          141          143          135           -8     -5.6      30       34       34',
  '          Nicobar Islands',
  '  2       Broken Row               100          200          300',
  '         Total (All India)         19,650       21,671       21,390       20,092       19,692       7,124           1.5',
]
  .join('\n')
  .split('\n')

test('state rows: numbers parsed, split names joined, header and short rows ignored', () => {
  const r = parseStates(states)
  assert.deepEqual(
    r.rows.map((x) => x.name),
    ['Andhra Pradesh', 'Andaman & Nicobar Islands'],
  )
  assert.deepEqual(r.rows[0].years, [19509, 21556, 21249, 19949, 19557])
  assert.deepEqual(r.total, [19650, 21671, 21390, 20092, 19692])
  assert.equal(r.rejected.length, 0)
})

test('city rows: wrong column count is rejected with a reason, not guessed', () => {
  const ok =
    ' 10      Chennai                  3,653     3,762       4     5       503      542    10        10    3,958    3,970     4      4'
  const bad = ' 11      Coimbatore               1,161     1,176      28    29       305'
  const r = parseCities([ok, bad])
  assert.equal(r.rows.length, 1)
  assert.deepEqual(
    [r.rows[0].accidents, r.rows[0].killed, r.rows[0].injured],
    [
      [3653, 3762],
      [503, 542],
      [3958, 3970],
    ],
  )
  assert.deepEqual(
    r.rejected.map((x) => x.reason),
    ['column count'],
  )
})

test('time bands parse and reconcile; the Unknown Time row is kept', () => {
  const l = (a, b) =>
    `${a}      1,000   10.0    1,000   10.0    1,000   10.0    1,000   10.0    ${b}   10.0`
  const r = parseTimeBands([l('06:.00 to 9:00 hrs (Day)', '2,000'), l('Unknown Time', '3,000')])
  assert.equal(r.rows.length, 2)
  assert.deepEqual(sumYears(r.rows), [2000, 2000, 2000, 2000, 5000])
})

test('downloads: HTML pages, tiny files and non-PDFs are refused', () => {
  const pdf = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(200_000)])
  assert.equal(checkDownload(pdf, 'application/pdf'), '')
  assert.match(checkDownload(Buffer.from('<html></html>'), 'text/html'), /content type/)
  assert.match(checkDownload(Buffer.alloc(10), 'application/pdf'), /too small/)
  assert.match(checkDownload(Buffer.alloc(200_000), 'application/pdf'), /%PDF/)
})

test('shipped snapshot reconciles with the published totals and keeps known values', () => {
  const d = JSON.parse(readFileSync('data/processed/official.json', 'utf8'))
  assert.ok(d.checks.length >= 6 && d.checks.every((c) => c.ok))
  assert.equal(d.quality.rejected, 0)
  const tn = d.states.find((s) => s.name === 'Tamil Nadu')
  assert.equal(tn.accidents[4], 67526)
  assert.equal(tn.killed[4], 18449)
  const chennai = d.cities.rows.find((c) => c.name === 'Chennai')
  assert.deepEqual([chennai.accidents[1], chennai.killed[1], chennai.injured[1]], [3762, 542, 3970])
  for (let i = 0; i < 5; i++)
    assert.equal(
      d.states.reduce((s, r) => s + r.accidents[i], 0),
      d.national.accidents[i],
    )
  assert.equal(d.quality.locationPrecision['Official coordinates'], 0)
})

test('registry records unresolved licences and blocked downloads instead of hiding them', () => {
  const r = JSON.parse(readFileSync('data/registry/sources.json', 'utf8'))
  assert.ok(r.primary.every((p) => p.licence))
  assert.ok(r.discovered.resources.every((x) => 'probe' in x && x.integrated === false))
  assert.match(JSON.stringify(r.primary), /not redistributed/)
})

test('road-user deaths: multi-line "Others" row is read and the rows reconcile', () => {
  const lines = [
    ' Pedestrians                                                        35,221                 36,526         3.7',
    ' % share in total                                                     20.4                   20.6',
    ' Others (other motor vehicles, animal drawn vehicle,',
    '                                                                    11,738                 11,890         1.3',
    ' cycle rickshaws, hand carts, & other persons)',
    ' Total                                                             46,959                 48,416         3.1',
  ]
  const r = parseRoadUsers(lines)
  assert.equal(r.rows.length, 2)
  assert.deepEqual(r.total, [46959, 48416])
  assert.deepEqual(
    [0, 1].map((i) => r.rows.reduce((s, x) => s + x.killed[i], 0)),
    r.total,
  )
})

test('snapshot: two-wheeler and pedestrian deaths match the published table', () => {
  const d = JSON.parse(readFileSync('data/processed/official.json', 'utf8'))
  const get = (n) => d.roadUsers.rows.find((r) => r.name === n).killed[1]
  assert.equal(get('Two-wheelers'), 81780)
  assert.equal(get('Pedestrians'), 36526)
  assert.equal(d.roadUsers.total[1], 177175)
})

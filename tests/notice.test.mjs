import assert from 'node:assert/strict'
import test from 'node:test'
import { clockText, describe, noticeShare, parse, span, stateAt } from '../src/notice.ts'

// Written for these tests. It is not a real notice.
const underpass = `The Traffic Police announce that the Riverside underpass at Lakeview Chowk will remain closed
from 7 December to 21 December 2026 for drainage repair. Riders should use the service road via Mill Road instead.`
const night = `Night work: the flyover between Station Square and Garden Gate will have repair work from 7 December
2026 till 14 December 2026, 10 pm to 5 am. Vehicles will be diverted through Old Market Road.`
const vague = 'Traffic may be slow near the market this week because of an event.'

const at = (m, d, h = 12, mi = 0) => Date.UTC(2026, m, d, h, mi) - 19800000 // IST wall clock

test('reads a closure, its dates and the alternative', () => {
  const p = parse(underpass, at(11, 5))
  assert.equal(p.hazard, 'underpass_closed')
  assert.equal(p.severity, 'Medium')
  assert.equal(p.alternative, true)
  assert.equal(p.confidence, 'high')
  assert.equal(new Date(p.start + 19800000).getUTCDate(), 7)
  assert.equal(new Date(p.end + 19800000).getUTCDate(), 21)
  assert.ok(p.places.some((x) => /Lakeview/.test(x)))
})

test('it expires at the end of the last day, not before', () => {
  const p = parse(underpass, at(11, 5))
  assert.equal(stateAt(p, at(11, 6)).kind, 'upcoming')
  assert.equal(stateAt(p, at(11, 7, 0, 1)).kind, 'active')
  assert.equal(stateAt(p, at(11, 21, 23, 30)).kind, 'active')
  assert.equal(stateAt(p, at(11, 22, 0, 1)).kind, 'ended')
  assert.match(describe(p, at(11, 20)), /^In force\. Ends in/)
})

test('daily hours that wrap past midnight are honoured', () => {
  const p = parse(night, at(11, 5))
  assert.equal(p.hazard, 'night_work')
  assert.equal(p.severity, 'High')
  assert.deepEqual(p.hours, { from: 22 * 60, to: 5 * 60 })
  assert.equal(stateAt(p, at(11, 8, 23, 0)).kind, 'active')
  assert.equal(stateAt(p, at(11, 9, 3, 0)).kind, 'active')
  assert.equal(stateAt(p, at(11, 9, 12, 0)).kind, 'paused')
  assert.equal(stateAt(p, at(11, 15, 1, 0)).kind, 'ended')
  const s = stateAt(p, at(11, 8, 23, 0))
  assert.equal(s.until, at(11, 9, 5, 0))
})

test('a notice with no readable dates is never used to warn', () => {
  const p = parse(vague, at(11, 5))
  assert.equal(p.confidence, 'low')
  assert.equal(stateAt(p, at(11, 5)).kind, 'unknown')
  assert.match(describe(p, at(11, 5)), /not used/i)
})

test('"7 to 21 December" is not mistaken for clock hours', () => {
  assert.equal(parse(underpass, at(11, 5)).hours, undefined)
})

test('no named alternative raises severity and says why', () => {
  const p = parse(
    'The level crossing LC-24 will be closed from 3 January to 5 January 2027.',
    at(11, 5),
  )
  assert.equal(p.hazard, 'crossing_closed')
  assert.equal(p.severity, 'High')
  assert.ok(p.notes.some((n) => /nowhere safe/.test(n)))
})

test('a start with no end stops after 30 days and says so', () => {
  const p = parse('The underpass will be closed from 1 December 2026.', at(11, 5))
  assert.equal(p.confidence, 'medium')
  assert.ok(p.notes.some((n) => /30 days/.test(n)))
  assert.equal(stateAt(p, at(11, 20)).kind, 'active')
})

test('helpers format plainly', () => {
  assert.equal(span(90 * 60000), '1 h 30 min')
  assert.equal(span(26 * 3600000), '1 d 2 h')
  assert.equal(clockText(22 * 60), '10 pm')
  assert.equal(clockText(5 * 60 + 30), '5:30 am')
  assert.match(noticeShare(parse(underpass, at(11, 5)), at(11, 5)), /Underpass closed/)
})

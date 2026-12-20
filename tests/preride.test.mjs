import assert from 'node:assert/strict'
import test from 'node:test'
import {
  isNight,
  levelOf,
  preRide,
  safeKmh,
  sights,
  spoken,
  stoppingMetres,
} from '../src/preride.ts'

const noon = Date.UTC(2026, 11, 20, 6, 30) // 12:00 IST
const night = Date.UTC(2026, 11, 20, 18, 0) // 23:30 IST

test('the cap leaves room to stop inside half of what you can see', () => {
  for (const s of sights)
    for (const surface of ['dry', 'wet']) {
      const cap = safeKmh(s.metres, surface, false)
      const t = s.metres <= 200 ? 2 : 1.5
      assert.ok(
        stoppingMetres(cap, surface, t) <= s.metres / 2 + 0.01 || cap === 10,
        `${s.id} ${surface} ${cap}`,
      )
    }
})

test('less sight or a wet road never raises the cap', () => {
  const caps = sights.map((s) => safeKmh(s.metres, 'dry', false))
  for (let i = 1; i < caps.length; i++) assert.ok(caps[i] <= caps[i - 1])
  for (const s of sights)
    assert.ok(safeKmh(s.metres, 'wet', false) <= safeKmh(s.metres, 'dry', false))
  assert.ok(safeKmh(200, 'dry', true) <= safeKmh(200, 'dry', false))
})

test('levels follow the visibility bands', () => {
  assert.deepEqual([1000, 700, 500, 300, 200, 100, 50].map(levelOf), [
    'green',
    'yellow',
    'yellow',
    'orange',
    'orange',
    'red',
    'red',
  ])
})

test('night is 7 pm to 6 am India time, with no daylight saving', () => {
  assert.equal(isNight(noon), false)
  assert.equal(isNight(night), true)
  assert.equal(isNight(Date.UTC(2026, 6, 1, 13, 29)), false) // 18:59 IST
  assert.equal(isNight(Date.UTC(2026, 6, 1, 13, 31)), true) // 19:01 IST
})

test('dense fog at night asks the rider to think about waiting', () => {
  const c = preRide(50, 'wet', night)
  assert.equal(c.level, 'red')
  assert.ok(c.cap <= 25)
  assert.ok(c.tips.some((t) => /wait/i.test(t)))
  assert.ok(c.tips.some((t) => /wet|slick|brake/i.test(t)))
  assert.match(spoken(c, 'hi'), /रफ्तार/)
})

test('a clear day gets a calm answer and no scare tips', () => {
  const c = preRide(1000, 'dry', noon)
  assert.equal(c.level, 'green')
  assert.equal(c.tips.length, 1)
})

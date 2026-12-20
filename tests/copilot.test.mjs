import assert from 'node:assert/strict'
import test from 'node:test'
import {
  alertPhrase,
  callPoints,
  digest,
  dueCall,
  evidencePack,
  tripScore,
} from '../src/copilot.ts'
import { initial } from '../src/engine.ts'

test('spoken calls exist in all three languages and carry the numbers', () => {
  assert.match(alertPhrase('en', 'Pothole', 183.7, 32), /Pothole ahead, 183 metres\. Slow to 32/)
  assert.match(alertPhrase('hi', 'Pothole', 90, null), /आगे गड्ढा है, 90 मीटर/)
  assert.match(alertPhrase('or', 'Blind crossing', 50, 20), /50 ମିଟର/)
  assert.equal(alertPhrase('en', 'Pothole', 90, null).includes('Slow'), false)
})

test('each call point is spoken once per hazard and the closest unheard one wins', () => {
  const spoken = new Set()
  assert.equal(dueCall(spoken, 'a', 500), null)
  assert.equal(dueCall(spoken, 'a', 390), 400)
  spoken.add('a@400')
  assert.equal(dueCall(spoken, 'a', 390), null)
  assert.equal(dueCall(spoken, 'a', 150), 200)
  spoken.add('a@200')
  assert.equal(dueCall(spoken, 'a', 60), 100)
  assert.equal(dueCall(spoken, 'b', 60), 100)
  assert.deepEqual([...callPoints], [400, 200, 100])
})

test('trip score drops with speed over hazards and never goes below zero', () => {
  const log = (speed) => ({
    title: 'Pothole passed',
    detail: `Nayapalli · ${speed} km/h`,
    at: 0,
    category: 'Hazard',
  })
  assert.equal(tripScore([]).score, 100)
  assert.equal(tripScore([log(30)]).score, 100)
  assert.equal(tripScore([log(50)]).score, 90)
  assert.equal(tripScore(Array.from({ length: 20 }, () => log(80))).score, 0)
  assert.equal(
    tripScore([{ title: 'Ride started', detail: '48 km/h', at: 0, category: 'Ride' }]).items.length,
    0,
  )
})

test('evidence pack is deterministic and its digest changes when anything changes', async () => {
  const r = initial(1_000_000)
  const a = JSON.stringify(evidencePack(r, [], 1_000_000, 'en'))
  const b = JSON.stringify(evidencePack(r, [], 1_000_000, 'en'))
  assert.equal(a, b)
  assert.equal((await digest(a)).length, 64)
  assert.equal(await digest(a), await digest(b))
  assert.notEqual(await digest(a), await digest(a.replace('dry', 'wet')))
  assert.match(a, /Simulation/)
})

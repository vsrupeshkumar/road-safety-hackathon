import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { createRelay, createWeather } from '../scripts/relay.mjs'
import { project, location, lengthM, hospitals, coordinates } from '../src/route.ts'
import { initial, forecast, brakingAt, approachPoint, step, seekBounds } from '../src/engine.ts'
import { packVote, readVote, profile } from '../src/transfer.ts'

const room = 'd'.repeat(32),
  device = 'e'.repeat(32),
  at = Date.now()
const report = { at, kind: 'Blind crossing', segment: 56 }
test('WGS84 round trips along whole corridor, pilot distance rejects remote fixes', () => {
  for (let m = 0; m <= lengthM; m += 7) {
    const result = project(...location(m).split(', ').map(Number))
    assert.ok(result.offset < 1)
    assert.ok(Math.abs(result.m - m) < 1)
  }
  assert.ok(project(20.28775, 85.81232).offset < 2)
  assert.ok(project(19.07, 72.88).offset > 100000)
  for (const h of hospitals) assert.match(coordinates(h.site), /^20\.[23]\d+, 85\.[78]\d+$/)
})
test('replay seeks stay bounded, brake window and wet approach move with speed', () => {
  const r = initial(at),
    h = forecast(r, at).ahead[0]
  for (const wet of [true, false]) {
    const m = approachPoint({ ...r, wet }, h)
    const b = brakingAt(r.speed, wet, h.m - m)
    assert.ok(b.timeLeft > 4.9 && b.timeLeft <= 5)
    assert.equal(b.reaction, 20)
  }
  assert.ok(approachPoint({ ...r, wet: true }, h) < approachPoint(r, h))
  const leaky = step(r, { type: 'leak' }, at)
  assert.equal(step(leaky, { type: 'seek', m: -10 }, at).m, r.m)
  const hold = step(leaky, { type: 'seek', m: lengthM }, at)
  assert.equal(hold.m, seekBounds(leaky).end)
  assert.equal(hold.speed, 0)
  assert.equal(step(hold, { type: 'seek', m: 0 }, at).m, hold.m)
  assert.equal(step(r, { type: 'reduce', speed: 100 }, at).speed, r.speed)
})
test('forwarded SMS is compact, scoped to group, expires and retains original source', async () => {
  const first = await profile(room, device)
  assert.notEqual(first, await profile('a'.repeat(32), device))
  assert.equal(first, await profile(room, device))
  const text = await packVote(room, first, report)
  assert.ok(text.length <= 160 && !text.includes(room))
  const decoded = await readVote(room, text, at)
  assert.deepEqual(decoded, { ...report, source: first })
  assert.equal(await packVote(room, device, decoded), text)
  assert.equal(await readVote(device, text, at), null)
  assert.equal(await readVote(room, text.replace('/56/', '/57/'), at), null)
  assert.equal(await readVote(room, text, at + 900000), null)
  assert.equal(await readVote(room, text, at - 31000), null)
})
test('three sources, retry, group isolation, clock bounds, expiry and data minimisation', (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const relay = createRelay(db, lengthM)
  const send = (values = {}, now = at) =>
    relay.handle({ room, device, report, ...values }, (status, data) => ({ status, ...data }), now)
  assert.equal(send().groups[0].count, 1)
  assert.equal(send().groups[0].count, 1)
  assert.equal(send({ device: '1'.repeat(32) }).groups[0].count, 2)
  assert.equal(send({ device: '2'.repeat(32) }).groups[0].count, 3)
  assert.deepEqual(send({ room: device, report: null }).groups, [])
  assert.equal(send({ report: { ...report, lat: 20 } }).status, 422)
  assert.equal(send({ report: { ...report, segment: 150 } }).status, 422)
  assert.equal(send({ report: { ...report, at: at + 31000 } }).status, 422)
  assert.equal(send({ room: 'short' }).status, 422)
  const stored = JSON.stringify(db.prepare('SELECT * FROM votes').all())
  assert.ok(!stored.includes(room) && !stored.includes(device))
  assert.equal(send({}, at + 900000).status, 410)
  assert.deepEqual(send({ report: null }, at + 900000).groups, [])
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM votes').get().n, 0)
})
test('weather uses city only, coalesces requests, labels IST and rejects bad readings', async () => {
  let calls = 0
  const current = {
    time: '2025-01-01T06:00',
    temperature_2m: 26,
    precipitation: 0,
    weather_code: 2,
    wind_speed_10m: 3,
  }
  const get = createWeather(async (url) => {
    calls++
    assert.ok(url.includes('latitude=20.29&longitude=85.82'))
    return Response.json({ current })
  })
  const readings = await Promise.all([get(), get(), get()])
  assert.equal((await get()).at, Date.parse('2025-01-01T00:30Z'))
  assert.equal(calls, 1)
  assert.equal(readings[0].temp, 26)
  await assert.rejects(
    createWeather(async () => Response.json({ current: { ...current, precipitation: -1 } })),
  )
  await assert.rejects(createWeather(async () => new Response(null, { status: 503 })))
})

test('stored city weather survives provider outage after server restart', async (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const current = {
    time: '2025-02-02T16:00',
    temperature_2m: 28,
    precipitation: 1.2,
    weather_code: 61,
    wind_speed_10m: 4,
  }
  const live = await createWeather(async () => Response.json({ current }), db)()
  const saved = await createWeather(async () => new Response(null, { status: 503 }), db)()
  assert.deepEqual(saved, { ...live, saved: true })
})

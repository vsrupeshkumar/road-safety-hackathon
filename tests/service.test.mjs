import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { app } from '../server.mjs'
import { createRelay, createWeather } from '../scripts/relay.mjs'
import { cityWeather } from '../src/weather.mjs'

const poll = { room: 'a'.repeat(32), device: 'b'.repeat(32), report: null }
const report = { at: Date.now(), kind: 'Pothole', segment: 130 }
function workspace(t) {
  const dir = mkdtempSync(join(tmpdir(), 'roadrelay-service-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

async function start(t, file = ':memory:') {
  const server = app(file, 6501)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve) => server.close(resolve)))
  return (payload, type = 'application/json') =>
    fetch(`http://127.0.0.1:${server.address().port}/api/relay`, {
      method: 'POST',
      headers: { 'Content-Type': type },
      body: Buffer.isBuffer(payload) ? payload : JSON.stringify(payload),
    })
}

test('relay accepts UTF-8 JSON and caps the packet in bytes', async (t) => {
  const post = await start(t)
  assert.equal((await post(poll, 'application/json; charset=utf-8')).status, 200)
  assert.equal((await post(poll, 'text/plain')).status, 415)
  assert.equal((await post(Buffer.from([34, 255, 34]))).status, 400)
  assert.equal((await post('é'.repeat(512))).status, 413)
  assert.equal((await post('é'.repeat(511))).status, 422)
})

test('concurrent duplicate votes keep one source per group and segment', async (t) => {
  const post = await start(t)
  const replies = await Promise.all(
    Array.from({ length: 30 }, (_, i) =>
      post({ ...poll, device: String(i % 3).repeat(32), report }),
    ),
  )
  for (const reply of replies) {
    assert.equal(reply.status, 200)
    assert.equal((await reply.json()).ack, report.at)
  }
  const result = await (await post(poll)).json()
  assert.deepEqual(result.groups, [
    { segment: 130, kind: report.kind, count: 3, oldest: report.at, latest: report.at },
  ])
  assert.deepEqual((await (await post({ ...poll, room: 'c'.repeat(32) })).json()).groups, [])
  assert.equal((await post({ ...poll, report: { ...report, segment: 131 } })).status, 422)
})

test('group polling remains readable during writer contention and delivery recovers', async (t) => {
  const file = join(workspace(t), 'drills.db')
  const post = await start(t, file)
  const other = new DatabaseSync(file)
  t.after(() => other.close())
  other.exec('BEGIN IMMEDIATE')
  assert.equal((await post(poll)).status, 200)
  const busy = await post({ ...poll, report })
  assert.equal(busy.status, 503)
  assert.equal(busy.headers.get('retry-after'), '1')
  other.exec('ROLLBACK')
  const receipt = await (await post({ ...poll, report })).json()
  assert.equal(receipt.ack, report.at)
  assert.equal(receipt.groups[0].count, 1)
})

const current = {
  time: '2025-02-28T16:00',
  temperature_2m: 27,
  precipitation: 0,
  wind_speed_10m: 4,
  weather_code: 2,
}
test('weather rejects impossible dates and invalid weather codes', async () => {
  for (const patch of [{ time: '2025-02-29T16:00' }, { weather_code: -1 }, { weather_code: 1.5 }])
    await assert.rejects(
      cityWeather(async () => Response.json({ current: { ...current, ...patch } })),
    )
})

test('damaged city cache cannot block startup or suppress newer provider readings', async (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const provider = async () => Response.json({ current })
  const expected = await createWeather(provider, db)()
  for (const payload of ['{', '{}', JSON.stringify({ ...expected, at: Number.MAX_SAFE_INTEGER })]) {
    db.prepare('UPDATE weather SET reading=?').run(payload)
    await assert.rejects(createWeather(async () => new Response(null, { status: 503 }), db))
    assert.deepEqual(await createWeather(provider, db)(), expected)
  }
})

test('a busy weather cache cannot mislabel a live reading as saved', async (t) => {
  const file = join(workspace(t), 'drills.db')
  const db = new DatabaseSync(file)
  t.after(() => db.close())
  const other = new DatabaseSync(file)
  t.after(() => other.close())
  const weather = createWeather(async () => Response.json({ current }), db)
  other.exec('BEGIN IMMEDIATE')
  const fresh = await weather()
  assert.equal(fresh.saved, undefined)
  assert.equal(fresh.temp, current.temperature_2m)
  other.exec('ROLLBACK')
})

test('invalid corridor lengths prevent startup', () => {
  for (const total of [NaN, 0, -1, Infinity, 1.5]) {
    assert.throws(() => app(':memory:', total), /route length/i)
  }
})

test('a forwarded vote from a fast phone cannot refresh itself on retry', (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  // Existing databases were created before arrival times were recorded.
  db.exec(`CREATE TABLE votes (room TEXT, device TEXT, segment INTEGER, kind TEXT, at INTEGER,
    PRIMARY KEY(room,device,segment,kind))`)
  const now = Date.now()
  const vote = { ...report, at: now + 30000 }
  const request = (relay, dt, report = vote) =>
    relay.handle({ ...poll, report }, (status, data) => ({ status, ...data }), now + dt)

  const original = request(createRelay(db, 6501), 0)
  assert.equal(original.ack, vote.at)
  assert.equal(original.groups[0].latest, now)
  const restarted = createRelay(db, 6501)
  assert.deepEqual(request(restarted, 5000).groups, original.groups)
  assert.deepEqual(request(restarted, 45000).groups, original.groups)
  assert.equal(request(restarted, 900000).status, 410)
  assert.deepEqual(request(restarted, 900000, null).groups, [])
  assert.deepEqual(request(restarted, 930000, null).groups, [])
  assert.equal(db.prepare('SELECT count(*) n FROM votes').get().n, 0)
})

test('CLI reports its assigned port and closes cleanly on SIGTERM', {
  timeout: 10000,
  skip: process.platform === 'win32',
}, async (t) => {
  const cwd = workspace(t)
  mkdirSync(join(cwd, 'dist'))
  writeFileSync(join(cwd, 'dist', 'route-length.txt'), '6501')
  writeFileSync(join(cwd, 'dist', 'index.html'), 'Ready')
  const child = spawn(
    process.execPath,
    [fileURLToPath(new URL('../server.mjs', import.meta.url))],
    {
      env: { ...process.env, PORT: '0', HOST: '127.0.0.1', DATA_DIR: cwd },
      cwd,
    },
  )
  t.after(() => {
    if (child.exitCode === null) child.kill('SIGKILL')
  })
  const exit = once(child, 'exit')
  const [line] = await Promise.race([once(child.stdout, 'data'), exit])
  const port = Number(String(line).trim().split(' ').at(-1))
  assert.ok(port > 0)
  const result = await fetch(`http://127.0.0.1:${port}/`)
  assert.equal(await result.text(), 'Ready')
  child.kill('SIGTERM')
  assert.deepEqual(await exit, [0, null])
})

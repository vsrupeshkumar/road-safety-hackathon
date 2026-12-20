import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { app } from '../server.mjs'
import { lengthM } from '../src/route.ts'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const sample = { id: randomUUID(), at: Date.now(), m: 3330, g: 4.8, lean: 73 }
async function start(file) {
  const server = app(file, lengthM)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = `http://127.0.0.1:${server.address().port}/api/drills`
  const send = (p) =>
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(p),
    })
  return { send, url, close: () => new Promise((resolve) => server.close(resolve)) }
}
test('one insert under concurrent retries, stable receipt after restart', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'roadrelay-'))
  const file = join(dir, 'drills.db')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const s = await start(file)
  const codes = await Promise.all(
    Array.from({ length: 10 }, async () => (await s.send(sample)).status),
  )
  assert.equal(codes.filter((n) => n === 201).length, 1)
  assert.equal(codes.filter((n) => n === 200).length, 9)
  await s.close()
  const again = await start(file)
  t.after(again.close)
  const receipt = await again.send(sample)
  assert.equal(receipt.status, 200)
  assert.deepEqual(await receipt.json(), { received: true, id: sample.id })
  assert.equal((await again.send({ ...sample, g: 3.8 })).status, 409)
})
test('bad IDs, out-of-range positions, extra fields and large records rejected', async (t) => {
  const s = await start(':memory:')
  t.after(s.close)
  for (const patch of [
    { id: '123' },
    { m: lengthM + 1 },
    { lean: 22 },
    { names: 'No personal details' },
  ]) {
    assert.equal((await s.send({ ...sample, ...patch })).status, 422)
  }
  assert.equal((await s.send('A'.repeat(1025))).status, 413)
  assert.equal((await fetch(s.url)).status, 404)
})

test('health probe answers 200 without exposing data and rejects writes', async (t) => {
  const s = await start(':memory:')
  t.after(s.close)
  const url = s.url.replace('/api/drills', '/api/health')
  const ok = await fetch(url)
  assert.equal(ok.status, 200)
  assert.deepEqual(await ok.json(), { ok: true })
  assert.equal((await fetch(url, { method: 'POST' })).status, 405)
})

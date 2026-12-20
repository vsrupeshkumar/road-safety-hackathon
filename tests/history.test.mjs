import assert from 'node:assert/strict'
import { once } from 'node:events'
import { test } from 'node:test'
import { app } from '../server.mjs'
import { caseEntry, evidenceEntry, procedureEntry, summary, tripEntry } from '../src/history.ts'
import { lengthM } from '../src/route.ts'

async function signedIn() {
  const server = app(':memory:', lengthM, 'dist', { accounts: { scrypt: { log2N: 10 } } })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = `http://127.0.0.1:${server.address().port}`
  const res = await fetch(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'h@example.in',
      name: 'H',
      password: 'river bus mango lantern',
      consent: true,
    }),
  })
  const cookie = res.headers.get('set-cookie').split(';')[0]
  const post = (entry) =>
    fetch(`${base}/api/history`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify(entry),
    })
  return { post, close: () => new Promise((r) => server.close(r)) }
}

const rec = {
  key: 'Loose gravel-12',
  status: 'Repair claimed',
  info: { kind: 'Loose gravel', m: 612, band: 'Medium', score: 4.5, riders: 4 },
  passes: [],
  history: [
    { at: 1_790_000_000_000, text: 'Sent to the agency' },
    { at: 1_790_000_500_000, text: 'Agency claims repair' },
  ],
}

test('every entry the app builds is accepted by the server', async (t) => {
  const s = await signedIn()
  t.after(s.close)
  const now = Date.now()
  const entries = [
    tripEntry(72, 3, now),
    evidenceEntry('a'.repeat(64), 2300, now),
    caseEntry(rec, now),
    procedureEntry('crash', 'You see or have a crash', 6, 2, now),
  ]
  for (const e of entries) {
    const res = await s.post(e)
    assert.equal(res.status, 201, `${e.kind}: ${JSON.stringify(await res.json())}`)
    assert.ok(summary(e).length > 3)
  }
})

test('a case change has one stable id, so saving it twice is one entry', async (t) => {
  const s = await signedIn()
  t.after(s.close)
  const first = caseEntry(rec, Date.now())
  const again = caseEntry(rec, Date.now() + 99999)
  assert.equal(first.id, again.id)
  assert.match(first.id, /^[A-Za-z0-9_-]{8,64}$/)
  assert.equal(first.at, 1_790_000_500_000)
  assert.equal((await s.post(first)).status, 201)
  assert.equal((await s.post(again)).status, 200)
  const later = caseEntry(
    {
      ...rec,
      status: 'Verified fixed',
      history: [...rec.history, { at: 1_790_001_000_000, text: 'Closed' }],
    },
    0,
  )
  assert.notEqual(later.id, first.id)
  assert.equal((await s.post(later)).status, 201)
})

test('ids from the builders are unique and fit the server’s rules', () => {
  const ids = new Set(Array.from({ length: 50 }, () => tripEntry(80, 1, Date.now()).id))
  assert.equal(ids.size, 50)
  for (const id of ids) assert.match(id, /^[A-Za-z0-9_-]{8,64}$/)
})

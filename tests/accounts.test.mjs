import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { app } from '../server.mjs'
import { cleanName, passwordProblem, validEmail } from '../scripts/accounts.mjs'
import { lengthM } from '../src/route.ts'

// Low cost keeps the suite quick. One test below checks the real cost is what is stored.
const cheap = { accounts: { scrypt: { log2N: 10 } } }
const password = 'river bus mango lantern'

async function start(file, options = cheap) {
  const server = app(file, lengthM, 'dist', options)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = `http://127.0.0.1:${server.address().port}`
  return { base, close: () => new Promise((resolve) => server.close(resolve)) }
}

// A tiny browser: one cookie jar per rider.
function rider(base) {
  let cookie = ''
  const call = async (method, path, body, headers = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(cookie ? { Cookie: cookie } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const set = res.headers.get('set-cookie')
    if (set) cookie = set.split(';')[0].endsWith('=') ? '' : set.split(';')[0]
    const text = await res.text()
    return { status: res.status, headers: res.headers, set, body: text ? JSON.parse(text) : null }
  }
  return {
    call,
    get cookie() {
      return cookie
    },
    set cookie(v) {
      cookie = v
    },
  }
}
const signup = (r, email, extra = {}) =>
  r.call('POST', '/api/auth/register', {
    email,
    name: 'Asha K',
    password,
    consent: true,
    ...extra,
  })
const entry = (n, kind = 'trip', over = {}) => ({
  id: `trip-${String(n).padStart(8, '0')}`,
  kind,
  at: 1_790_000_000_000 + n * 1000,
  title: `Trip ${n}`,
  body: kind === 'trip' ? { score: 80, passed: 3 } : {},
  ...over,
})
const temp = (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'roadrelay-acct-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return join(dir, 'drills.db')
}

test('password rules follow NIST: length, no composition rules, blocklist', () => {
  assert.match(passwordProblem('a'.repeat(14)), /at least 15/)
  assert.equal(passwordProblem('river bus mango lantern'), null)
  // Only lower-case letters and spaces. No symbols or digits are required.
  assert.equal(passwordProblem('correct horse battery staple'), null)
  assert.match(passwordProblem('x'.repeat(129)), /at most 128/)
  assert.match(passwordProblem('PasswordPassword'), /easy to guess/)
  assert.match(passwordProblem('aaaaaaaaaaaaaaaaaaaa'), /easy to guess/)
  assert.match(passwordProblem('asha.kumar-is-here', 'asha.kumar@example.in'), /email/)
  assert.match(passwordProblem('my roadrelay login ok'), /app name/)
  // Each Unicode code point counts once, so an emoji is not two characters.
  assert.match(passwordProblem('🚲🛵🚌🚗🚕🚙🚎🏍🚜🚛🚚🚐🚑🚒'), /at least 15/)
  assert.equal(passwordProblem('🚲🛵🚌🚗🚕🚙🚎🏍🚜🚛🚚🚐🚑🚒🚓'), null)
  assert.match(passwordProblem(42), /Enter a password/)
})

test('email and name checks', () => {
  assert.equal(validEmail('asha@example.in'), true)
  for (const bad of [
    '',
    'asha',
    'a@b',
    'a b@c.in',
    'a@b.in\n',
    'a@@b.in',
    `${'a'.repeat(250)}@b.in`,
  ])
    assert.equal(validEmail(bad), false, bad)
  assert.equal(cleanName('  Asha   K\u0007 '), 'Asha K')
  assert.equal(cleanName(''), null)
  assert.equal(cleanName('x'.repeat(61)), null)
})

test('registering signs the rider in with a locked-down cookie and stores no secrets in the clear', async (t) => {
  const file = temp(t)
  const s = await start(file)
  t.after(s.close)
  const r = rider(s.base)
  const res = await signup(r, 'Asha@Example.in')
  assert.equal(res.status, 201)
  assert.equal(res.body.user.email, 'asha@example.in')
  assert.deepEqual(Object.keys(res.body.user).sort(), ['created', 'email', 'id', 'name'])
  assert.match(
    res.set,
    /^rr_sid=[A-Za-z0-9_-]{43}; HttpOnly; SameSite=Strict; Path=\/; Max-Age=1209600$/,
  )
  assert.equal((await r.call('GET', '/api/auth/me')).body.user.email, 'asha@example.in')

  const db = new DatabaseSync(file)
  t.after(() => db.close())
  const user = db.prepare('SELECT * FROM users').get()
  assert.match(user.hash, /^scrypt\$10\$8\$1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/)
  assert.ok(!user.hash.includes(password))
  const token = r.cookie.split('=')[1]
  const stored = db.prepare('SELECT token FROM sessions').get().token
  assert.match(stored, /^[a-f0-9]{64}$/)
  assert.notEqual(stored, token, 'only a hash of the session id is stored')
})

test('the default password cost is the OWASP scrypt minimum', async (t) => {
  const file = temp(t)
  const s = await start(file, {})
  t.after(s.close)
  const r = rider(s.base)
  assert.equal((await signup(r, 'real.cost@example.in')).status, 201)
  const db = new DatabaseSync(file)
  t.after(() => db.close())
  assert.match(db.prepare('SELECT hash FROM users').get().hash, /^scrypt\$17\$8\$1\$/)
})

test('bad sign-ups are refused with a reason a person can act on', async (t) => {
  const s = await start(':memory:')
  t.after(s.close)
  const r = rider(s.base)
  assert.equal((await signup(r, 'a@example.in', { consent: false })).status, 422)
  assert.equal((await signup(r, 'a@example.in', { consent: undefined })).status, 422)
  assert.equal((await signup(r, 'not-an-email')).status, 422)
  assert.equal((await signup(r, 'a@example.in', { name: '  ' })).status, 422)
  const short = await signup(r, 'a@example.in', { password: 'too short' })
  assert.equal(short.status, 422)
  assert.match(short.body.error, /15 characters/)
  assert.equal((await signup(r, 'a@example.in', { admin: true })).status, 422)
  assert.equal((await signup(r, 'ok@example.in')).status, 201)
  assert.equal((await signup(rider(s.base), 'OK@example.in')).status, 409)
})

test('sign in is generic about which half was wrong and throttles guessing', async (t) => {
  const s = await start(':memory:')
  t.after(s.close)
  await signup(rider(s.base), 'guess@example.in')
  const r = rider(s.base)
  const wrongPassword = await r.call('POST', '/api/auth/login', {
    email: 'guess@example.in',
    password: 'not the right one at all',
  })
  const wrongEmail = await r.call('POST', '/api/auth/login', {
    email: 'nobody@example.in',
    password: 'not the right one at all',
  })
  assert.equal(wrongPassword.status, 401)
  assert.deepEqual(wrongPassword.body, wrongEmail.body)
  for (let i = 0; i < 7; i++)
    await r.call('POST', '/api/auth/login', {
      email: 'guess@example.in',
      password: `bad guess ${i} here`,
    })
  // Eight failures lock the account for the window, even for the right password.
  const locked = await r.call('POST', '/api/auth/login', { email: 'guess@example.in', password })
  assert.equal(locked.status, 429)
  assert.ok(Number(locked.headers.get('retry-after')) > 0)
  assert.equal((await r.call('GET', '/api/auth/me')).body.user, null)
})

test('sign in works, sign out ends the session on the server', async (t) => {
  const s = await start(':memory:')
  t.after(s.close)
  await signup(rider(s.base), 'cycle@example.in')
  const r = rider(s.base)
  const login = await r.call('POST', '/api/auth/login', { email: ' Cycle@Example.in ', password })
  assert.equal(login.status, 200)
  const old = r.cookie
  assert.equal((await r.call('GET', '/api/auth/me')).body.user.name, 'Asha K')
  assert.equal((await r.call('POST', '/api/auth/logout', {})).status, 200)
  assert.equal((await r.call('GET', '/api/auth/me')).body.user, null)
  r.cookie = old // a stolen copy of the old cookie no longer works
  assert.equal((await r.call('GET', '/api/auth/me')).body.user, null)
  assert.equal((await r.call('GET', '/api/history')).status, 401)
})

test('sessions expire', async (t) => {
  const file = temp(t)
  const s = await start(file)
  t.after(s.close)
  const r = rider(s.base)
  await signup(r, 'late@example.in')
  const db = new DatabaseSync(file)
  t.after(() => db.close())
  db.prepare('UPDATE sessions SET expires=?').run(Date.now() - 1000)
  assert.equal((await r.call('GET', '/api/auth/me')).body.user, null)
})

test('cross-site and non-JSON writes are refused', async (t) => {
  const s = await start(':memory:')
  t.after(s.close)
  const r = rider(s.base)
  await signup(r, 'csrf@example.in')
  const evil = { Origin: 'https://evil.example' }
  assert.equal((await r.call('POST', '/api/history', entry(1), evil)).status, 403)
  assert.equal(
    (await r.call('POST', '/api/history', entry(1), { 'Sec-Fetch-Site': 'cross-site' })).status,
    403,
  )
  assert.equal((await r.call('DELETE', '/api/history', undefined, evil)).status, 403)
  const form = await fetch(`${s.base}/api/history`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain', Cookie: r.cookie },
    body: JSON.stringify(entry(1)),
  })
  assert.equal(form.status, 415)
  assert.equal((await r.call('POST', '/api/history', entry(1))).status, 201)
})

test('history: idempotent saves, strict shapes, newest first, filters and cursors', async (t) => {
  const s = await start(':memory:')
  t.after(s.close)
  const r = rider(s.base)
  assert.equal((await r.call('POST', '/api/history', entry(1))).status, 401)
  await signup(r, 'hist@example.in')
  assert.equal((await r.call('POST', '/api/history', entry(1))).status, 201)
  assert.equal((await r.call('POST', '/api/history', entry(1))).status, 200)
  assert.equal(
    (await r.call('POST', '/api/history', entry(1, 'trip', { title: 'Changed' }))).status,
    409,
  )
  for (let n = 2; n <= 5; n++) await r.call('POST', '/api/history', entry(n))
  await r.call('POST', '/api/history', {
    id: 'evidence-0001',
    kind: 'evidence',
    at: 1_790_000_100_000,
    title: 'Evidence pack',
    body: { digest: 'a'.repeat(64), bytes: 2048 },
  })
  const all = await r.call('GET', '/api/history?limit=3')
  assert.equal(all.body.items.length, 3)
  assert.equal(all.body.more, true)
  assert.equal(all.body.items[0].id, 'evidence-0001')
  assert.ok(all.body.items[0].at > all.body.items[1].at)
  const last = all.body.items[2]
  const next = await r.call('GET', `/api/history?limit=10&before=${last.at}&beforeId=${last.id}`)
  assert.deepEqual(
    next.body.items.map((i) => i.id),
    ['trip-00000003', 'trip-00000002', 'trip-00000001'],
  )
  assert.equal(next.body.more, false)
  const onlyTrips = await r.call('GET', '/api/history?kind=trip&limit=50')
  assert.equal(onlyTrips.body.items.length, 5)
  assert.equal((await r.call('GET', '/api/history?kind=nope')).status, 422)

  const bad = [
    entry(9, 'trip', { body: { score: 101, passed: 1 } }),
    entry(9, 'trip', { kind: 'selfie' }),
    entry(9, 'trip', { id: 'short' }),
    entry(9, 'trip', { id: '../../etc/passwd' }),
    entry(9, 'trip', { title: '' }),
    entry(9, 'trip', { at: Date.now() + 86400000 }),
    entry(9, 'trip', { at: 12 }),
    { ...entry(9), extra: 1 },
    entry(9, 'evidence', { body: { digest: 'zz', bytes: 5 } }),
    entry(9, 'case', { body: { key: 'k', status: 'Hacked', kind: 'Pothole' } }),
    entry(9, 'procedure', { body: { procedure: 'Bad Name', steps: 3, done: 1 } }),
    entry(9, 'procedure', { body: { procedure: 'crash', steps: 3, done: 4 } }),
  ]
  for (const b of bad)
    assert.equal(
      (await r.call('POST', '/api/history', b)).status,
      422,
      JSON.stringify(b).slice(0, 80),
    )
  const big = await r.call(
    'POST',
    '/api/history',
    entry(9, 'trip', { body: { score: 1, passed: 1, pad: 'x'.repeat(9000) } }),
  )
  assert.ok([413, 422].includes(big.status))
})

test('paging does not skip entries that share a timestamp', async (t) => {
  const s = await start(':memory:')
  t.after(s.close)
  const r = rider(s.base)
  await signup(r, 'ties@example.in')
  for (const n of [1, 2, 3, 4, 5])
    await r.call('POST', '/api/history', entry(n, 'trip', { at: 1_790_000_000_000 }))
  const seen = []
  let query = '?limit=2'
  for (let page = 0; page < 5; page++) {
    const res = await r.call('GET', `/api/history${query}`)
    seen.push(...res.body.items.map((i) => i.id))
    if (!res.body.more) break
    const last = res.body.items.at(-1)
    query = `?limit=2&before=${last.at}&beforeId=${last.id}`
  }
  assert.deepEqual(seen, [
    'trip-00000005',
    'trip-00000004',
    'trip-00000003',
    'trip-00000002',
    'trip-00000001',
  ])
})

test('one rider never sees or deletes another rider’s history', async (t) => {
  const s = await start(':memory:')
  t.after(s.close)
  const a = rider(s.base)
  const b = rider(s.base)
  await signup(a, 'a@example.in')
  await signup(b, 'b@example.in')
  await a.call('POST', '/api/history', entry(1))
  assert.equal((await b.call('GET', '/api/history')).body.items.length, 0)
  assert.equal((await b.call('DELETE', '/api/history/trip-00000001')).status, 404)
  // The same id can exist for two riders without clashing.
  assert.equal(
    (await b.call('POST', '/api/history', entry(1, 'trip', { title: 'Mine' }))).status,
    201,
  )
  assert.equal((await a.call('GET', '/api/history')).body.items[0].title, 'Trip 1')
  assert.equal((await a.call('DELETE', '/api/history/trip-00000001')).status, 200)
  assert.equal((await a.call('DELETE', '/api/history/trip-00000001')).status, 404)
  assert.equal((await b.call('GET', '/api/history')).body.items.length, 1)
  await b.call('POST', '/api/history', entry(2))
  assert.equal((await b.call('DELETE', '/api/history')).body.deleted, 2)
})

test('history and sign-in survive a restart of the server', async (t) => {
  const file = temp(t)
  const first = await start(file)
  const r = rider(first.base)
  await signup(r, 'keep@example.in')
  await r.call('POST', '/api/history', entry(1))
  await first.close()
  const second = await start(file)
  t.after(second.close)
  // The old cookie still works, and so does a fresh sign-in.
  const same = rider(second.base)
  same.cookie = r.cookie
  assert.equal((await same.call('GET', '/api/history')).body.items.length, 1)
  const fresh = rider(second.base)
  assert.equal(
    (await fresh.call('POST', '/api/auth/login', { email: 'keep@example.in', password })).status,
    200,
  )
  assert.equal((await fresh.call('GET', '/api/history')).body.items[0].id, 'trip-00000001')
})

test('export returns everything held and no password hash; deleting the account removes it all', async (t) => {
  const file = temp(t)
  const s = await start(file)
  t.after(s.close)
  const r = rider(s.base)
  await signup(r, 'bye@example.in')
  await r.call('POST', '/api/history', entry(1))
  const out = await r.call('GET', '/api/account/export')
  assert.equal(out.status, 200)
  assert.equal(out.body.history.length, 1)
  assert.ok(!JSON.stringify(out.body).includes('scrypt'))

  assert.equal(
    (await r.call('DELETE', '/api/account', { password: 'wrong wrong wrong wrong' })).status,
    401,
  )
  assert.equal((await r.call('DELETE', '/api/account', {})).status, 422)
  assert.equal((await r.call('DELETE', '/api/account', { password })).status, 200)
  assert.equal((await r.call('GET', '/api/auth/me')).body.user, null)
  assert.equal(
    (await rider(s.base).call('POST', '/api/auth/login', { email: 'bye@example.in', password }))
      .status,
    401,
  )
  const db = new DatabaseSync(file)
  t.after(() => db.close())
  for (const table of ['users', 'sessions', 'history'])
    assert.equal(db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n, 0, table)
})

test('the drill and relay routes still refuse non-JSON and oversized bodies', async (t) => {
  const s = await start(':memory:')
  t.after(s.close)
  const send = (path, body, type = 'application/json') =>
    fetch(`${s.base}${path}`, { method: 'POST', headers: { 'Content-Type': type }, body })
  assert.equal((await send('/api/drills', '{}', 'text/plain')).status, 415)
  assert.equal((await send('/api/drills', 'x'.repeat(2000))).status, 413)
  assert.equal((await send('/api/drills', '{nope')).status, 400)
})

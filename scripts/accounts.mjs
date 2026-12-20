import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

// Accounts and saved history. Everything here is optional for riders: the app works
// without signing in, and nothing below is reachable from the relay or drill routes.
//
// Choices and where they come from (see docs/Procedure.md for the links):
//  - Password hashing: scrypt at OWASP's minimum, N=2^17 (128 MiB), r=8, p=1.
//  - Passwords: at least 15 characters when it is the only factor, up to 128 accepted,
//    no composition rules, a blocklist of obvious choices (NIST SP 800-63B-4, section 3.1.1).
//  - Sessions: 256 random bits, only a SHA-256 of the id is stored, HttpOnly + SameSite=Strict
//    cookie (OWASP Session Management Cheat Sheet asks for at least 64 bits).
//  - Failed logins are throttled, as NIST requires for online guessing.
const scryptAsync = promisify(scrypt)
export const passwordRules = { min: 15, max: 128 }
export const historyKinds = ['trip', 'evidence', 'case', 'procedure']
const dayMs = 86400000
const sessionDays = 14
const historyLimit = 2000
const bodyLimit = 8192
const throttle = { fails: 8, windowMs: 900000, ipFails: 40, signups: 10, signupWindowMs: 3600000 }

// Short on purpose. NIST asks for a blocklist sized to stop what an attacker tries first
// before the throttle bites. A production list should be a published breach list.
const blocked = new Set(
  [
    'passwordpassword',
    'password12345678',
    'password123456789',
    'qwertyuiopasdfgh',
    'qwertyuiop123456',
    '123456789012345',
    '1234567890123456',
    '111111111111111',
    'aaaaaaaaaaaaaaa',
    'iloveyouiloveyou',
    'letmeinletmein1',
    'welcomewelcome1',
    'administrator123',
    'changemechangeme',
    'roadrelayroadrelay',
    'bharatbharatbharat',
    'indiaindiaindiaindia',
    'abcdefghijklmnop',
    '0123456789abcdef',
  ].map((s) => s.toLowerCase()),
)

const sha = (value) => createHash('sha256').update(value).digest('hex')
const points = (text) => [...text].length

const control = (ch) => {
  const code = ch.codePointAt(0)
  return code < 32 || code === 127
}

export function validEmail(email) {
  return (
    typeof email === 'string' &&
    email.length <= 254 &&
    ![...email].some((ch) => control(ch) || /\s/.test(ch)) &&
    /^[^@]+@[^@.]+(?:\.[^@.]+)+$/.test(email)
  )
}

export function cleanName(name) {
  if (typeof name !== 'string') return null
  const trimmed = [...name]
    .filter((ch) => !control(ch))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
  return points(trimmed) >= 1 && points(trimmed) <= 60 ? trimmed : null
}

// Returns a message for the person, or null when the password is acceptable.
export function passwordProblem(password, email = '') {
  if (typeof password !== 'string') return 'Enter a password.'
  const length = points(password)
  if (length < passwordRules.min)
    return `Use at least ${passwordRules.min} characters. A few random words work well.`
  if (length > passwordRules.max) return `Use at most ${passwordRules.max} characters.`
  const lower = password.toLowerCase()
  if (blocked.has(lower) || new Set(lower).size < 4) return 'That password is too easy to guess.'
  const local = String(email).split('@')[0].toLowerCase()
  if (local.length >= 4 && lower.includes(local))
    return 'Do not build the password from your email address.'
  if (lower.includes('roadrelay')) return 'Do not build the password from the app name.'
  return null
}

export function createAccounts(db, options = {}) {
  const cost = { log2N: 17, r: 8, p: 1, ...options.scrypt }
  const maxHashing = options.maxHashing ?? 2
  db.exec(`PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
 hash TEXT NOT NULL, created INTEGER NOT NULL, consent INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (
 token TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 created INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
CREATE TABLE IF NOT EXISTS history (
 id TEXT NOT NULL, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 kind TEXT NOT NULL, at INTEGER NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
 PRIMARY KEY(user, id));
CREATE INDEX IF NOT EXISTS history_by_time ON history(user, at DESC);`)
  const q = {
    userByEmail: db.prepare('SELECT * FROM users WHERE email=?'),
    userById: db.prepare('SELECT id,email,name,created FROM users WHERE id=?'),
    newUser: db.prepare('INSERT INTO users(email,name,hash,created,consent) VALUES(?,?,?,?,?)'),
    newSession: db.prepare('INSERT INTO sessions(token,user,created,expires) VALUES(?,?,?,?)'),
    session: db.prepare(
      `SELECT s.token, s.expires, u.id, u.email, u.name, u.created
       FROM sessions s JOIN users u ON u.id=s.user WHERE s.token=? AND s.expires>?`,
    ),
    extend: db.prepare('UPDATE sessions SET expires=? WHERE token=?'),
    dropSession: db.prepare('DELETE FROM sessions WHERE token=?'),
    dropExpired: db.prepare('DELETE FROM sessions WHERE expires<=?'),
    dropUser: db.prepare('DELETE FROM users WHERE id=?'),
    count: db.prepare('SELECT count(*) AS n FROM history WHERE user=?'),
    one: db.prepare('SELECT id,kind,at,title,body FROM history WHERE user=? AND id=?'),
    add: db.prepare(
      'INSERT INTO history(id,user,kind,at,title,body) VALUES(?,?,?,?,?,?) ON CONFLICT(user,id) DO NOTHING',
    ),
    remove: db.prepare('DELETE FROM history WHERE user=? AND id=?'),
    clear: db.prepare('DELETE FROM history WHERE user=?'),
    page: db.prepare(
      'SELECT id,kind,at,title,body FROM history WHERE user=? AND (at<? OR (at=? AND id<?)) ORDER BY at DESC, id DESC LIMIT ?',
    ),
    pageKind: db.prepare(
      `SELECT id,kind,at,title,body FROM history
       WHERE user=? AND kind=? AND (at<? OR (at=? AND id<?)) ORDER BY at DESC, id DESC LIMIT ?`,
    ),
    all: db.prepare(
      'SELECT id,kind,at,title,body FROM history WHERE user=? ORDER BY at DESC, id DESC',
    ),
  }

  const failures = new Map() // key -> { n, first }
  const signups = new Map() // ip -> { n, first }
  let hashing = 0
  let dummy

  async function hashPassword(password) {
    const salt = randomBytes(16)
    const key = await derive(password, salt, cost)
    return `scrypt$${cost.log2N}$${cost.r}$${cost.p}$${salt.toString('base64')}$${key.toString('base64')}`
  }
  function derive(password, salt, c) {
    const N = 2 ** c.log2N
    return scryptAsync(password.normalize('NFKC'), salt, 32, {
      N,
      r: c.r,
      p: c.p,
      maxmem: 128 * N * c.r * 2 + 1048576,
    })
  }
  async function verify(password, stored) {
    const [scheme, log2N, r, p, salt, key] = String(stored).split('$')
    if (scheme !== 'scrypt') return false
    const c = { log2N: Number(log2N), r: Number(r), p: Number(p) }
    if (!(c.log2N >= 4 && c.log2N <= 20 && c.r >= 1 && c.r <= 32 && c.p >= 1 && c.p <= 8))
      return false
    const expected = Buffer.from(key, 'base64')
    const actual = await derive(password, Buffer.from(salt, 'base64'), c)
    return expected.length === actual.length && timingSafeEqual(expected, actual)
  }
  // Hashing is memory hungry, so only a couple run at once. The rest are told to retry.
  async function gated(work) {
    if (hashing >= maxHashing) throw Object.assign(new Error('busy'), { status: 503 })
    hashing++
    try {
      return await work()
    } finally {
      hashing--
    }
  }

  function blockedFor(key, limit, now) {
    const f = failures.get(key)
    if (!f || now - f.first > throttle.windowMs) return 0
    return f.n >= limit ? Math.ceil((f.first + throttle.windowMs - now) / 1000) : 0
  }
  function fail(key, now) {
    const f = failures.get(key)
    if (!f || now - f.first > throttle.windowMs) failures.set(key, { n: 1, first: now })
    else f.n++
  }

  const cookieName = 'rr_sid'
  const read = (req) => {
    const header = req.headers.cookie ?? ''
    for (const part of header.split(';')) {
      const [k, ...v] = part.trim().split('=')
      if (k === cookieName) return v.join('=')
    }
    return ''
  }
  const secure = (req) => req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https'
  function setCookie(res, req, value, maxAge) {
    res.setHeader(
      'Set-Cookie',
      `${cookieName}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure(req) ? '; Secure' : ''}`,
    )
  }
  function open(res, req, user, now) {
    const token = randomBytes(32).toString('base64url')
    q.newSession.run(sha(token), user, now, now + sessionDays * dayMs)
    setCookie(res, req, token, sessionDays * 86400)
  }
  function who(req, now = Date.now()) {
    const token = read(req)
    if (!token) return null
    const row = q.session.get(sha(token), now)
    if (!row) return null
    // A session with less than half its life left is renewed, so active riders stay in.
    if (row.expires - now < (sessionDays * dayMs) / 2)
      q.extend.run(now + sessionDays * dayMs, row.token)
    return { id: row.id, email: row.email, name: row.name, created: row.created, token: row.token }
  }
  const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, created: u.created })

  // Same-site only: browsers mark cross-site fetches, and an Origin that is not this host is refused.
  function sameSite(req) {
    if (req.headers['sec-fetch-site'] === 'cross-site') return false
    const origin = req.headers.origin
    if (!origin) return true
    try {
      return new URL(origin).host === req.headers.host
    } catch {
      return false
    }
  }

  const shapes = {
    trip: (b) =>
      Number.isInteger(b.score) &&
      b.score >= 0 &&
      b.score <= 100 &&
      Number.isInteger(b.passed) &&
      b.passed >= 0 &&
      b.passed <= 999,
    evidence: (b) =>
      typeof b.digest === 'string' &&
      /^[a-f0-9]{64}$/.test(b.digest) &&
      Number.isInteger(b.bytes) &&
      b.bytes > 0 &&
      b.bytes < 5e6,
    case: (b) =>
      typeof b.key === 'string' &&
      b.key.length <= 80 &&
      ['Open', 'Sent', 'Repair claimed', 'Verified fixed', 'Reopened'].includes(b.status) &&
      typeof b.kind === 'string' &&
      b.kind.length <= 40,
    procedure: (b) =>
      typeof b.procedure === 'string' &&
      /^[a-z0-9-]{1,40}$/.test(b.procedure) &&
      Number.isInteger(b.steps) &&
      b.steps >= 1 &&
      b.steps <= 40 &&
      Number.isInteger(b.done) &&
      b.done >= 0 &&
      b.done <= b.steps,
  }
  const plain = (o) => o && typeof o === 'object' && !Array.isArray(o)
  const idOk = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(v)

  function validEntry(p, now) {
    if (!plain(p) || Object.keys(p).sort().join(',') !== 'at,body,id,kind,title')
      return 'Invalid entry'
    if (!idOk(p.id)) return 'Invalid id'
    if (!historyKinds.includes(p.kind)) return 'Unknown kind'
    if (typeof p.title !== 'string' || points(p.title) < 1 || points(p.title) > 120)
      return 'Invalid title'
    if (!Number.isSafeInteger(p.at) || p.at < 1577836800000 || p.at > now + 300000)
      return 'Invalid time'
    if (!plain(p.body) || !shapes[p.kind](p.body)) return 'Invalid details'
    if (Buffer.byteLength(JSON.stringify(p.body)) > bodyLimit) return 'Too large'
    return null
  }
  const out = (row) => ({
    id: row.id,
    kind: row.kind,
    at: row.at,
    title: row.title,
    body: JSON.parse(row.body),
  })

  const wait = (res, seconds, reply) => {
    res.setHeader('Retry-After', String(seconds))
    return reply(429, { error: 'Too many attempts. Try again later.', retry: seconds })
  }

  // Returns true when the request was one of ours.
  async function handle(req, res, uri, { json, body, now = Date.now() }) {
    const reply = (status, value) => {
      json(status, value)
      return true
    }
    const url = new URL(req.url, 'http://localhost')
    const ip = req.socket.remoteAddress ?? '?'
    const write = !['GET', 'HEAD'].includes(req.method)
    const mine =
      uri.startsWith('/api/auth/') ||
      uri.startsWith('/api/account') ||
      uri.startsWith('/api/history')
    if (!mine) return false
    if (write && !sameSite(req)) return reply(403, { error: 'Cross-site request refused' })

    if (uri === '/api/auth/me' && req.method === 'GET') {
      const user = who(req, now)
      return reply(200, { user: user ? publicUser(user) : null })
    }

    if (uri === '/api/auth/register' && req.method === 'POST') {
      const p = await body(2048)
      const s = signups.get(ip)
      if (s && now - s.first < throttle.signupWindowMs && s.n >= throttle.signups)
        return wait(res, Math.ceil((s.first + throttle.signupWindowMs - now) / 1000), reply)
      if (!plain(p) || Object.keys(p).sort().join(',') !== 'consent,email,name,password')
        return reply(422, { error: 'Enter your name, email and password.' })
      const email = typeof p.email === 'string' ? p.email.trim().toLowerCase() : ''
      const name = cleanName(p.name)
      if (!name) return reply(422, { error: 'Enter a name up to 60 characters.' })
      if (!validEmail(email)) return reply(422, { error: 'Enter a valid email address.' })
      if (p.consent !== true)
        return reply(422, { error: 'Read and accept the data notice to create an account.' })
      const problem = passwordProblem(p.password, email)
      if (problem) return reply(422, { error: problem })
      if (q.userByEmail.get(email))
        return reply(409, { error: 'That email already has an account.' })
      if (!s || now - s.first >= throttle.signupWindowMs) signups.set(ip, { n: 1, first: now })
      else s.n++
      const hash = await gated(() => hashPassword(p.password))
      let id
      try {
        id = Number(q.newUser.run(email, name, hash, now, now).lastInsertRowid)
      } catch (error) {
        if (/UNIQUE/.test(String(error?.message)))
          return reply(409, { error: 'That email already has an account.' })
        throw error
      }
      open(res, req, id, now)
      return reply(201, { user: publicUser(q.userById.get(id)) })
    }

    if (uri === '/api/auth/login' && req.method === 'POST') {
      const p = await body(2048)
      if (!plain(p) || Object.keys(p).sort().join(',') !== 'email,password')
        return reply(422, { error: 'Enter your email and password.' })
      const email = typeof p.email === 'string' ? p.email.trim().toLowerCase() : ''
      if (typeof p.password !== 'string' || points(p.password) > passwordRules.max || !email)
        return reply(401, { error: 'Email or password is not right.' })
      const mailKey = `mail:${email}`
      const ipKey = `ip:${ip}`
      const late = Math.max(
        blockedFor(mailKey, throttle.fails, now),
        blockedFor(ipKey, throttle.ipFails, now),
      )
      if (late) return wait(res, late, reply)
      const row = q.userByEmail.get(email)
      // An unknown email still pays for one hash, so timing does not reveal who has an account.
      dummy ??= await hashPassword('not a real password')
      const ok = await gated(() => verify(p.password, row ? row.hash : dummy))
      if (!row || !ok) {
        fail(mailKey, now)
        fail(ipKey, now)
        return reply(401, { error: 'Email or password is not right.' })
      }
      failures.delete(mailKey)
      open(res, req, row.id, now)
      return reply(200, { user: publicUser(row) })
    }

    if (uri === '/api/auth/logout' && req.method === 'POST') {
      const token = read(req)
      if (token) q.dropSession.run(sha(token))
      setCookie(res, req, '', 0)
      return reply(200, { ok: true })
    }

    // Everything below needs a signed-in rider.
    const user = who(req, now)
    if (!user) return reply(401, { error: 'Sign in to use saved history.' })

    if (uri === '/api/account/export' && req.method === 'GET') {
      const items = q.all.all(user.id).map(out)
      return reply(200, {
        exported: now,
        account: publicUser(user),
        note: 'Everything RoadRelay stores about this account.',
        history: items,
      })
    }

    if (uri === '/api/account' && req.method === 'DELETE') {
      const p = await body(2048)
      if (!plain(p) || typeof p.password !== 'string' || points(p.password) > passwordRules.max)
        return reply(422, { error: 'Enter your password to delete the account.' })
      const key = `mail:${user.email}`
      const late = blockedFor(key, throttle.fails, now)
      if (late) return wait(res, late, reply)
      const row = q.userByEmail.get(user.email)
      if (!(await gated(() => verify(p.password, row.hash)))) {
        fail(key, now)
        return reply(401, { error: 'That password is not right.' })
      }
      q.dropUser.run(user.id) // sessions and history go with it
      setCookie(res, req, '', 0)
      return reply(200, { deleted: true })
    }

    if (uri === '/api/history' && req.method === 'GET') {
      const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 50, 1), 200)
      // The cursor is the last row seen: its time and id, so rows sharing a millisecond are not skipped.
      const before = Number(url.searchParams.get('before')) || Number.MAX_SAFE_INTEGER
      const beforeId = url.searchParams.get('beforeId') ?? ''
      const kind = url.searchParams.get('kind')
      if (kind && !historyKinds.includes(kind)) return reply(422, { error: 'Unknown kind' })
      const rows = kind
        ? q.pageKind.all(user.id, kind, before, before, beforeId, limit + 1)
        : q.page.all(user.id, before, before, beforeId, limit + 1)
      return reply(200, { items: rows.slice(0, limit).map(out), more: rows.length > limit })
    }

    if (uri === '/api/history' && req.method === 'POST') {
      const p = await body(bodyLimit + 1024)
      const problem = validEntry(p, now)
      if (problem) return reply(422, { error: problem })
      const text = JSON.stringify(p.body)
      if (q.count.get(user.id).n >= historyLimit && !q.one.get(user.id, p.id))
        return reply(409, { error: 'History is full. Delete old entries first.' })
      const { changes } = q.add.run(p.id, user.id, p.kind, p.at, p.title, text)
      const row = q.one.get(user.id, p.id)
      if (row.kind !== p.kind || row.at !== p.at || row.title !== p.title || row.body !== text)
        return reply(409, { error: 'A different entry already uses that id.' })
      return reply(changes ? 201 : 200, { id: p.id, saved: true })
    }

    if (uri === '/api/history' && req.method === 'DELETE') {
      const { changes } = q.clear.run(user.id)
      return reply(200, { deleted: Number(changes) })
    }

    const one = /^\/api\/history\/([A-Za-z0-9_-]{8,64})$/.exec(uri)
    if (one && req.method === 'DELETE') {
      const { changes } = q.remove.run(user.id, one[1])
      return changes ? reply(200, { deleted: 1 }) : reply(404, { error: 'Not found' })
    }
    return reply(405, { error: 'Method not allowed' })
  }

  function expire(now = Date.now()) {
    q.dropExpired.run(now)
    for (const [k, f] of failures) if (now - f.first > throttle.windowMs) failures.delete(k)
    for (const [k, s] of signups) if (now - s.first > throttle.signupWindowMs) signups.delete(k)
  }
  return { handle, expire, who }
}

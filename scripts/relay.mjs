import { cityWeather, validWeather } from '../src/weather.mjs'
import { createHash } from 'node:crypto'
const hash = (value) => createHash('sha256').update(value).digest('hex')
const id = (v) => typeof v === 'string' && /^[a-f0-9]{32}$/.test(v)
const fields = (p, keys) => p && Object.keys(p).sort().join(',') === keys
const windowMs = 900000
// SQLite extended error codes retain the primary code in their low byte.
export function isBusy(error) {
  const code = error?.errcode & 255
  return code === 5 || code === 6 // SQLITE_BUSY or SQLITE_LOCKED
}

export function createRelay(db, total) {
  db.exec(`CREATE TABLE IF NOT EXISTS votes (
 room TEXT, device TEXT, segment INTEGER, kind TEXT, at INTEGER, observed_at INTEGER,
 PRIMARY KEY(room,device,segment,kind));
 CREATE INDEX IF NOT EXISTS expiry ON votes(at);`)
  // Keep the original time for deduplication and the first arrival bound for
  // display. Retries from a phone up to 30 s ahead cannot extend an observation.
  const columns = db.prepare('PRAGMA table_info(votes)').all()
  if (!columns.some((col) => col.name === 'observed_at'))
    db.exec('ALTER TABLE votes ADD COLUMN observed_at INTEGER')
  const stale = db.prepare('SELECT 1 FROM votes WHERE at<=? LIMIT 1')
  const purge = db.prepare('DELETE FROM votes WHERE at<=?')
  const vote = db.prepare(`INSERT INTO votes(room,device,segment,kind,at,observed_at)
 VALUES(?,?,?,?,?,?) ON CONFLICT(room,device,segment,kind) DO UPDATE SET
 at=excluded.at, observed_at=excluded.observed_at WHERE excluded.at > votes.at`)
  const expiredRetry = db.prepare(`SELECT 1 FROM votes
 WHERE room=? AND device=? AND segment=? AND kind=? AND observed_at<=?`)
  const read = db.prepare(`SELECT segment, kind, count(*) AS count,
 min(coalesce(observed_at,at)) AS oldest, max(coalesce(observed_at,at)) AS latest
 FROM votes WHERE room=? AND coalesce(observed_at,at)>? AND coalesce(observed_at,at)<=?
 GROUP BY segment,kind ORDER BY segment,kind`)
  function expire(now = Date.now()) {
    // Polls already filter stale rows. They should not require a write lock.
    try {
      const cutoff = now - windowMs
      if (stale.get(cutoff)) purge.run(cutoff)
    } catch (error) {
      if (!isBusy(error)) throw error
    }
  }
  expire()
  return {
    expire,
    handle(p, json, now = Date.now()) {
      if (!fields(p, 'device,report,room') || !id(p.device) || !id(p.room))
        return json(422, { error: 'Invalid group' })
      const room = hash(p.room)
      const r = p.report
      expire(now)
      if (r !== null) {
        if (
          !fields(r, 'at,kind,segment') ||
          !['Pothole', 'Loose gravel', 'Blind crossing'].includes(r.kind) ||
          !Number.isInteger(r.segment) ||
          r.segment < 0 ||
          r.segment * 50 >= total ||
          !Number.isSafeInteger(r.at) ||
          r.at > now + 30000
        )
          return json(422, { error: 'Invalid report' })
        if (r.at <= now - windowMs) return json(410, { error: 'Report expired' })
        const key = [room, hash(p.room + p.device), r.segment, r.kind]
        const { changes } = vote.run(...key, r.at, Math.min(r.at, now))
        // A fast handset can retry an expired observation before its own TTL elapses.
        if (!changes && expiredRetry.get(...key, now - windowMs))
          return json(410, { error: 'Report expired' })
      }
      return json(200, { ack: r?.at ?? null, now, groups: read.all(room, now - windowMs, now) })
    },
  }
}
export function createWeather(request = fetch, db) {
  db?.exec('CREATE TABLE IF NOT EXISTS weather (id INTEGER PRIMARY KEY, reading TEXT)')
  const last = db?.prepare('SELECT reading FROM weather WHERE id=1').get()
  let cached
  let until = 0
  let pending
  if (last) {
    try {
      const reading = JSON.parse(last.reading)
      if (validWeather(reading) && fields(reading, 'at,code,rain,temp,wind'))
        cached = { ...reading, saved: true }
    } catch {
      // The next successful city request replaces a damaged cache entry.
    }
  }
  async function pull() {
    let current
    try {
      current = await cityWeather(request)
    } catch (error) {
      if (!cached) throw error
      until = Date.now() + 60000
      cached = { ...cached, saved: true }
      return cached
    }
    until = Date.now() + 600000
    if (cached && cached.at > current.at) return cached
    cached = current
    try {
      db?.prepare('INSERT OR REPLACE INTO weather VALUES(1,?)').run(JSON.stringify(current))
    } catch (error) {
      // Preserve a valid provider response even if persistence is temporarily unavailable.
      if (!isBusy(error)) console.error('Weather cache write failed', error.code)
      until = Date.now() + 60000
    }
    return cached
  }
  return async () => {
    if (Date.now() < until) return cached
    pending ??= pull().finally(() => {
      pending = undefined
    })
    return pending
  }
}

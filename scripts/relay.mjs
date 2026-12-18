import { cityWeather } from '../src/weather.mjs'
import { createHash } from 'node:crypto'
const hash = (value) => createHash('sha256').update(value).digest('hex')
const id = (v) => typeof v === 'string' && /^[a-f0-9]{32}$/.test(v)
const fields = (p, keys) => p && Object.keys(p).sort().join(',') === keys
const windowMs = 900000
export function createRelay(db, total) {
  db.exec(`CREATE TABLE IF NOT EXISTS votes (
 room TEXT, device TEXT, segment INTEGER, kind TEXT, at INTEGER,
 PRIMARY KEY(room,device,segment,kind));
 CREATE INDEX IF NOT EXISTS expiry ON votes(at);`)
  const purge = db.prepare('DELETE FROM votes WHERE at<=?')
  const vote = db.prepare(`INSERT INTO votes VALUES(?,?,?,?,?)
 ON CONFLICT(room,device,segment,kind) DO UPDATE SET at=max(at,excluded.at)`)
  const read =
    db.prepare(`SELECT segment, kind, count(*) AS count, min(at) AS oldest, max(at) AS latest
 FROM votes WHERE room=? AND at>? GROUP BY segment,kind ORDER BY segment,kind`)
  function expire(now = Date.now()) {
    purge.run(now - windowMs)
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
        vote.run(room, hash(p.room + p.device), r.segment, r.kind, Math.min(r.at, now))
      }
      return json(200, { ack: r?.at ?? null, now, groups: read.all(room, now - windowMs) })
    },
  }
}
export function createWeather(request = fetch, db) {
  db?.exec('CREATE TABLE IF NOT EXISTS weather (id INTEGER PRIMARY KEY, reading TEXT)')
  const last = db?.prepare('SELECT reading FROM weather WHERE id=1').get()
  let cached = last ? { ...JSON.parse(last.reading), saved: true } : undefined,
    until = 0,
    pending
  async function pull() {
    try {
      const current = await cityWeather(request)
      if (!cached || cached.at <= current.at) {
        cached = current
        db?.prepare('INSERT OR REPLACE INTO weather VALUES(1,?)').run(JSON.stringify(current))
      }
      until = Date.now() + 600000
      return cached
    } catch (e) {
      if (!cached) throw e
      until = Date.now() + 60000
      cached = { ...cached, saved: true }
      return cached
    }
  }
  return async () => {
    if (Date.now() < until) return cached
    pending ??= pull().finally(() => {
      pending = undefined
    })
    return pending
  }
}

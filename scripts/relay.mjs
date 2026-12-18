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
const url =
  'https://api.open-meteo.com/v1/forecast?latitude=20.29&longitude=85.82&current=temperature_2m,precipitation,weather_code,wind_speed_10m&timezone=Asia%2FKolkata'
export function createWeather(request = fetch) {
  let cached,
    until = 0,
    pending
  async function pull() {
    const response = await request(url, { signal: AbortSignal.timeout(5500) })
    if (!response.ok) throw Error('Provider unavailable')
    const { current } = await response.json()
    const {
      time,
      temperature_2m: temp,
      precipitation: rain,
      weather_code: code,
      wind_speed_10m: wind,
    } = current
    const at = Date.parse(`${time}+05:30`)
    if (
      ![at, temp, rain, code, wind].every(Number.isFinite) ||
      rain < 0 ||
      wind < 0 ||
      at > Date.now() + 900000
    )
      throw Error('Invalid weather')
    cached = { at, temp, rain, code, wind }
    until = Date.now() + 600000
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

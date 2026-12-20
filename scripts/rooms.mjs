import { createHash } from 'node:crypto'

// Message rooms. A room is a secret 32-character code; the server keeps only a hash of it, so
// a database leak does not list the codes. Messages are plain text, not end-to-end encrypted,
// and anyone with the code can read and write. Roles are self-declared and not verified.
const hash = (value) => createHash('sha256').update(value).digest('hex')
const id = (v) => typeof v === 'string' && /^[a-f0-9]{32}$/.test(v)
const exact = (p, keys) => p && typeof p === 'object' && Object.keys(p).sort().join(',') === keys
const clean = (v, max) => {
  if (typeof v !== 'string') return ''
  // Control characters are dropped, runs of blanks collapse, and the length is capped.
  return v
    .replace(/\p{Cc}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}
export const kinds = ['riders', 'case']
export const roles = ['rider', 'officer', 'repair']
export const limits = { text: 280, name: 20, title: 60, keep: 400, perMinute: 20, gapMs: 700 }
const week = 7 * 86400000
const maxRooms = 5000

export function createRooms(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS rooms (room TEXT PRIMARY KEY, kind TEXT, title TEXT, made INTEGER);
 CREATE TABLE IF NOT EXISTS room_messages (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, room TEXT, device TEXT, name TEXT, role TEXT, text TEXT, at INTEGER);
 CREATE INDEX IF NOT EXISTS room_order ON room_messages(room, seq);
 CREATE INDEX IF NOT EXISTS room_expiry ON room_messages(at);`)
  const meta = db.prepare('SELECT kind, title, made FROM rooms WHERE room=?')
  const count = db.prepare('SELECT count(*) AS n FROM rooms')
  const open = db.prepare('INSERT OR IGNORE INTO rooms VALUES (?,?,?,?)')
  const add = db.prepare(
    'INSERT INTO room_messages(room,device,name,role,text,at) VALUES (?,?,?,?,?,?)',
  )
  const recent = db.prepare(
    'SELECT count(*) AS n, max(at) AS last FROM room_messages WHERE device=? AND at>?',
  )
  const trim = db.prepare(`DELETE FROM room_messages WHERE room=? AND seq <=
   (SELECT seq FROM room_messages WHERE room=? ORDER BY seq DESC LIMIT 1 OFFSET ?)`)
  const read = db.prepare(
    'SELECT seq, device, name, role, text, at FROM room_messages WHERE room=? AND seq>? ORDER BY seq LIMIT 100',
  )
  const old = db.prepare('DELETE FROM room_messages WHERE at<=?')
  const empty = db.prepare(
    'DELETE FROM rooms WHERE made<=? AND room NOT IN (SELECT DISTINCT room FROM room_messages)',
  )
  return {
    expire(now = Date.now()) {
      old.run(now - week)
      empty.run(now - week)
    },
    handle(p, json, now = Date.now()) {
      if (
        !exact(p, 'device,open,room,send,since') ||
        !id(p.room) ||
        !id(p.device) ||
        !Number.isSafeInteger(p.since) ||
        p.since < 0
      )
        return json(422, { error: 'Invalid room request' })
      const room = hash(p.room)
      const device = hash(p.room + p.device)
      let info = meta.get(room)
      if (!info) {
        if (p.open === null) return json(404, { error: 'No such room' })
        const kind = p.open?.kind
        const title = clean(p.open?.title, limits.title)
        if (!exact(p.open, 'kind,title') || !kinds.includes(kind) || !title)
          return json(422, { error: 'Invalid room' })
        if (count.get().n >= maxRooms) return json(503, { error: 'Too many rooms right now' })
        open.run(room, kind, title, now)
        info = meta.get(room)
      }
      if (p.send !== null) {
        const name = clean(p.send?.name, limits.name)
        const text = clean(p.send?.text, limits.text)
        if (!exact(p.send, 'name,role,text') || !name || !text || !roles.includes(p.send.role))
          return json(422, { error: 'Invalid message' })
        const lately = recent.get(device, now - 60000)
        if (lately.n >= limits.perMinute || now - (lately.last ?? 0) < limits.gapMs)
          return json(429, { error: 'Too fast. Wait a moment.' })
        add.run(room, device, name, p.send.role, text, now)
        trim.run(room, room, limits.keep)
      }
      const messages = read.all(room, p.since).map((m) => ({
        seq: m.seq,
        name: m.name,
        role: m.role,
        text: m.text,
        at: m.at,
        mine: m.device === device,
      }))
      return json(200, {
        now,
        room: { kind: info.kind, title: info.title },
        messages,
        last: messages.at(-1)?.seq ?? p.since,
      })
    },
  }
}

import assert from 'node:assert/strict'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { createRooms, limits } from '../scripts/rooms.mjs'

const code = 'a'.repeat(32)
const other = 'b'.repeat(32)
const dev1 = '1'.repeat(32)
const dev2 = '2'.repeat(32)
const t0 = Date.UTC(2026, 11, 20, 6, 0)

function setup() {
  const db = new DatabaseSync(':memory:')
  const rooms = createRooms(db)
  const call = (p, now = t0) => {
    let out
    rooms.handle(p, (status, body) => (out = { status, body }), now)
    return out
  }
  const base = (over = {}) => ({
    room: code,
    device: dev1,
    since: 0,
    open: null,
    send: null,
    ...over,
  })
  const say = (text, over = {}, now = t0) =>
    call(base({ send: { name: 'Asha', role: 'rider', text }, ...over }), now)
  return { db, rooms, call, base, say }
}
const open = { kind: 'riders', title: 'Morning ride group' }

test('a room must be opened before anyone can read it, and it keeps its title and kind', () => {
  const { call, base } = setup()
  assert.equal(call(base()).status, 404)
  const made = call(base({ open }))
  assert.equal(made.status, 200)
  assert.deepEqual(made.body.room, open)
  // A second device joins by code alone and sees the same room.
  assert.deepEqual(call(base({ device: dev2 })).body.room, open)
})

test('messages arrive in order, since works, and each reader sees which are theirs', () => {
  const { call, base, say } = setup()
  call(base({ open }))
  say('Pothole near Nayapalli', {}, t0)
  const reply = call(
    base({ device: dev2, send: { name: 'Ravi', role: 'repair', text: 'Crew goes tomorrow' } }),
    t0 + 5000,
  )
  assert.equal(reply.body.messages.length, 2)
  assert.deepEqual(
    reply.body.messages.map((m) => m.mine),
    [false, true],
  )
  const first = call(base({ since: 0 }), t0 + 6000).body
  assert.deepEqual(
    first.messages.map((m) => m.mine),
    [true, false],
  )
  const later = call(base({ since: first.messages[0].seq }), t0 + 6000).body
  assert.equal(later.messages.length, 1)
  assert.equal(later.messages[0].role, 'repair')
  assert.equal(later.last, first.last)
})

test('input is checked: shape, role, length, control characters and blank text', () => {
  const { call, base, say } = setup()
  call(base({ open }))
  assert.equal(call({ ...base(), extra: 1 }).status, 422)
  assert.equal(call(base({ room: 'short' })).status, 422)
  assert.equal(say('   ').status, 422)
  assert.equal(say('hi', { send: { name: 'A', role: 'admin', text: 'hi' } }).status, 422)
  assert.equal(call(base({ open: { kind: 'bogus', title: 'x' }, room: other })).status, 422)
  const long = say('x'.repeat(1000), {}, t0 + 5000)
  assert.equal(long.body.messages.at(-1).text.length, limits.text)
  const ctrl = say('a\u0000b\u0007c\n\nd', {}, t0 + 9000)
  assert.equal(ctrl.body.messages.at(-1).text, 'a b c d')
})

test('a device cannot flood a room', () => {
  const { say, call, base } = setup()
  call(base({ open }))
  assert.equal(say('one').status, 200)
  assert.equal(say('two', {}, t0 + 100).status, 429)
  let last
  for (let i = 1; i <= limits.perMinute; i++) last = say(`m${i}`, {}, t0 + i * 1000)
  assert.equal(last.status, 429)
  assert.equal(say('later', {}, t0 + 70000).status, 200)
})

test('the room code is never stored, rooms are separate, and old messages expire', () => {
  const { db, rooms, call, base, say } = setup()
  call(base({ open }))
  say('private words')
  call(base({ room: other, open: { kind: 'case', title: 'Pothole near Jayadev Vihar' } }))
  assert.equal(call(base({ room: other })).body.messages.length, 0)
  const dump = JSON.stringify([
    db.prepare('SELECT * FROM rooms').all(),
    db.prepare('SELECT * FROM room_messages').all(),
  ])
  assert.ok(!dump.includes(code) && !dump.includes(dev1))
  rooms.expire(t0 + 8 * 86400000)
  assert.equal(db.prepare('SELECT count(*) AS n FROM room_messages').get().n, 0)
  assert.equal(db.prepare('SELECT count(*) AS n FROM rooms').get().n, 0)
})

test('a room keeps only its latest messages', () => {
  const { db, call, base, say } = setup()
  call(base({ open }))
  for (let i = 0; i < limits.keep + 5; i++) {
    const d = String(i % 30)
      .padStart(2, '0')
      .repeat(16)
    call(base({ device: d, send: { name: 'R', role: 'rider', text: `m${i}` } }), t0 + i * 1000)
  }
  assert.ok(db.prepare('SELECT count(*) AS n FROM room_messages').get().n <= limits.keep + 1)
  assert.equal(say('x', { device: dev1 }, t0 + 999999).status, 200)
})

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { checked, emergencyNumbers, procedures, sourceById, sources } from '../src/procedure.ts'

const doc = readFileSync(new URL('../docs/Procedure.md', import.meta.url), 'utf8')

test('every source is an https link on a recognised publisher and has a stated use', () => {
  const ids = new Set()
  for (const s of sources) {
    assert.ok(!ids.has(s.id), `duplicate source ${s.id}`)
    ids.add(s.id)
    const url = new URL(s.url)
    assert.equal(url.protocol, 'https:', s.id)
    assert.match(
      url.hostname,
      /(^|\.)(gov\.in|nic\.in|ihmcl\.co\.in|nist\.gov|owasp\.org|sja\.org\.uk)$/,
      `${s.id} is on ${url.hostname}`,
    )
    assert.ok(s.used.length > 30, `${s.id} says what it was used for`)
    assert.ok(s.publisher && s.title)
  }
})

test('every step cites sources that exist, or is openly our own choice', () => {
  const seen = new Set()
  for (const p of procedures) {
    assert.ok(p.steps.length >= 4, p.id)
    for (const step of p.steps) {
      const key = `${p.id}/${step.id}`
      assert.ok(!seen.has(key), `duplicate step ${key}`)
      seen.add(key)
      assert.ok(step.text.length > 8 && step.detail.length > 30, key)
      for (const id of step.from) assert.ok(sourceById(id), `${key} cites missing source ${id}`)
    }
  }
  // Steps about the law, money or medicine must have a source. Design choices may not.
  const needs = ['fearless', 'cashless', 'spine', 'call', 'safe', 'notice', 'erase']
  for (const p of procedures)
    for (const step of p.steps)
      if (needs.includes(step.id))
        assert.ok(step.from.length > 0, `${p.id}/${step.id} needs a source`)
})

test('every source in the app is also listed in docs/Procedure.md, with the date it was read', () => {
  assert.match(checked, /^\d{4}-\d{2}-\d{2}$/)
  assert.ok(doc.includes(checked), 'the document states the same check date')
  for (const s of sources) assert.ok(doc.includes(s.url), `${s.id} missing from the document`)
})

test('the emergency numbers are the ones the sources give, and no others are shown', () => {
  assert.deepEqual(
    emergencyNumbers.map((n) => n.number),
    ['112', '108', '1033'],
  )
  for (const n of emergencyNumbers) for (const id of n.from) assert.ok(sourceById(id), n.number)
  const said = (id) => sourceById(id).used
  assert.match(said('erss'), /112/)
  assert.match(said('erss-pib'), /108/)
  assert.match(said('nh1033'), /1033/)
})

test('claims stay inside what the sources say', () => {
  const text = JSON.stringify(procedures)
  // Figures that appear must match the cited release.
  assert.match(sourceById('pm-rahat').used, /1\.5 lakh.*7 days/)
  assert.match(text, /1\.5 lakh.*7 days/)
  // The UK first-aid page says nothing about helmets, so the app must not either.
  assert.match(sourceById('sja').used, /UK page/)
  assert.match(text, /does not cover helmets/)
  assert.doesNotMatch(text, /remove (the|a|their) helmet/i)
})

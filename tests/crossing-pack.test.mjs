// The review pack: revisions, withdrawal, atomic imports, files and storage failures.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { corridorId, decideCrossing, initialState, isReview, reviewLimits } from '../src/crossing.ts'
import {
  addLook, canonical, crc32, createRepository, describe, draftFrom, emptyStore, exportPack, importPack, ingest, installDraft, maxPackBytes,
  nextRevision, parsePack, peopleSay, saveDraft, withdraw,
} from '../src/crossingPack.ts'
import { demoSites, scenarioEpochMs as T } from '../src/evaluate/crossing.ts'
import { rng } from '../src/presets.ts'

const site = demoSites[0]
const id = site.siteId
const freeze = (x) => {
  if (x && typeof x === 'object' && !Object.isFrozen(x)) Object.values(Object.freeze(x)).forEach(freeze)
  return x
}
const installed = (...sites) => {
  const r = ingest(emptyStore(), sites.length ? sites : [site], T)
  assert.ok(r.ok, r.reason)
  return freeze(r.store)
}
const file = (store) => JSON.stringify(exportPack(store, T))
/** Browser-like storage. fail(op, key) may throw or return 'torn' for a half write. */
function memory(fail = () => {}) {
  const map = new Map()
  const guard = (op, key) => fail(op, key)
  return {
    map,
    getItem: (k) => {
      guard('get', k)
      return map.get(k) ?? null
    },
    setItem: (k, v) => void map.set(k, guard('set', k) === 'torn' ? v.slice(0, v.length >> 1) : v),
    removeItem: (k) => {
      guard('remove', k)
      map.delete(k)
    },
  }
}
const states = (store) => store.records.map((r) => `${r.siteId}@${r.revision}:${r.state}`)

// ---------------------------------------------------------------- transitions
test('draft, review, withdraw, renew', () => {
  let r = saveDraft(emptyStore(), draftFrom(site, emptyStore()))
  assert.ok(r.ok && r.store.draft.state === 'draft' && !r.store.records.length)
  r = installDraft(r.store, T)
  assert.deepEqual([r.ok, r.store.draft, states(r.store)], [true, null, [`${id}@1:reviewed`]])
  r = withdraw(r.store, id, T)
  assert.deepEqual(states(r.store), [`${id}@2:withdrawn`])
  assert.equal(withdraw(r.store, id, T).reason, 'already-withdrawn')
  assert.equal(nextRevision(r.store, id), 3)
  r = installDraft(saveDraft(r.store, draftFrom(site, r.store)).store, T)
  assert.deepEqual(states(r.store), [`${id}@3:reviewed`])
  assert.deepEqual(describe(r.store, site.expiresAtMs).map((d) => d.status), ['expired'])
})

test('refusals have stable reasons and leave the store alone', () => {
  const store = installed({ ...site, revision: 5 })
  const before = JSON.stringify(store)
  const reason = (...sites) => ingest(store, sites, T).reason
  assert.equal(reason(), 'empty-pack')
  assert.equal(reason({ ...site, revision: 4 }), 'stale-revision')
  assert.equal(reason({ ...site, revision: 5, toM: 3951 }), 'conflicting-revision')
  assert.equal(reason({ ...site, revision: 5, state: 'withdrawn' }), 'conflicting-revision')
  assert.equal(reason({ ...site, revision: 6, state: 'draft' }), 'draft-in-pack')
  assert.equal(reason({ ...site, revision: 6, reviewedAtMs: T + 1 }), 'future-review')
  assert.equal(reason({ ...site, revision: 6 }, { ...site, revision: 7 }), 'duplicate-site')
  assert.equal(reason({ ...site, revision: 6 }, { ...site, siteId: 'demo-b', toM: 1 }), 'invalid-review')
  assert.equal(reason(null), 'invalid-review')
  for (const now of [NaN, 0, -1, 1.5, Infinity]) assert.equal(ingest(store, [site], now).reason, 'bad-clock')
  assert.equal(withdraw(store, 'demo-b', T).reason, 'not-installed')
  assert.equal(installDraft(store, T).reason, 'not-installed')
  const old = saveDraft(store, { ...site, expiresAtMs: T })
  assert.equal(installDraft(old.store, T).reason, 'expired-review')
  assert.equal(JSON.stringify(store), before)
})

test('an identical record is harmless, whatever the field order', () => {
  const store = installed()
  const shuffled = Object.fromEntries(Object.entries(site).toReversed())
  const r = ingest(store, [shuffled], T + 1)
  assert.deepEqual([r.ok, r.changed, r.unchanged], [true, [], [id]])
  assert.deepEqual(r.store.records, store.records)
})

test('a review can always be withdrawn, also with a slow clock or at the last revision', () => {
  assert.ok(withdraw(installed(), id, site.reviewedAtMs - 1).ok)
  assert.equal(ingest(emptyStore(), [{ ...site, revision: reviewLimits.maxRevision }], T).reason, 'revision-exhausted')
  const store = installed({ ...site, revision: reviewLimits.maxRevision - 1 })
  const gone = withdraw(store, id, T)
  assert.deepEqual(states(gone.store), [`${id}@${reviewLimits.maxRevision}:withdrawn`])
  // After the last revision nothing can bring it back.
  assert.equal(installDraft({ ...gone.store, draft: { ...site, state: 'draft' } }, T).reason, 'revision-exhausted')
})

test('site ids that look like object properties are ordinary ids', () => {
  for (const siteId of ['constructor', 'prototype', 'valueof', 'tostring', 'hasownproperty']) {
    const store = installed({ ...site, siteId })
    assert.equal(nextRevision(emptyStore(), siteId), 1)
    assert.equal(ingest(store, [{ ...site, siteId, revision: 1, toM: 3949 }], T).reason, 'conflicting-revision')
    assert.ok(withdraw(store, siteId, T).ok)
    assert.ok(importPack(emptyStore(), file(store), T).ok)
  }
  const p = file(installed()).replace('"siteId"', '"__proto__":{"state":"reviewed"},"siteId"')
  assert.equal(parsePack(p).reason, 'invalid-review')
  assert.equal({}.state, undefined)
})

test('the inventory limit counts withdrawn markers and is all or nothing', () => {
  const many = (n, from = 0) => Array.from({ length: n }, (_, i) => ({ ...site, siteId: `site-${from + i}` }))
  const full = installed(...many(reviewLimits.maxSites))
  assert.equal(ingest(full, many(1, 9000), T).reason, 'too-many-sites')
  assert.equal(ingest(emptyStore(), many(reviewLimits.maxSites + 1), T).reason, 'too-many-sites')
  assert.ok(withdraw(full, 'site-7', T).ok)
})

// ---------------------------------------------------------------- properties
const history = (r, siteId) => {
  // One issuer writes revisions 1..n of a site. Some of them are withdrawals.
  const n = 1 + Math.floor(r() * 5)
  return Array.from({ length: n }, (_, i) => ({ ...site, siteId, revision: i + 1, state: r() < 0.35 ? 'withdrawn' : 'reviewed', toM: 3950 + i }))
}
const shuffle = (list, r) => {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

test('property: any order with duplicates ends at the newest revisions, and nothing goes back', () => {
  for (let seed = 1; seed <= 150; seed++) {
    const r = rng(seed)
    const all = ['alpha', 'bravo', 'constructor'].flatMap((s) => history(r, s))
    const newest = [...Map.groupBy(all, (x) => x.siteId).values()].map((h) => h.at(-1))
    const finals = [1, 2].map(() => {
      let store = emptyStore()
      for (const record of shuffle([...all, ...all], r)) {
        const before = freeze(structuredClone(store))
        const result = ingest(before, [record], T, 'this-phone')
        const held = before.records.find((x) => x.siteId === record.siteId)
        if (!held || record.revision > held.revision) assert.ok(result.ok && result.changed.length === 1)
        else if (record.revision === held.revision) assert.ok(result.ok && result.unchanged.length === 1)
        else assert.equal(result.reason, 'stale-revision')
        if (result.ok) store = result.store
        for (const x of before.records) assert.ok(store.records.find((y) => y.siteId === x.siteId).revision >= x.revision)
      }
      return store
    })
    assert.deepEqual(finals[0], finals[1])
    assert.deepEqual(finals[0].records.map(canonical).sort(), newest.map(canonical).sort())
  }
})

test('property: one bad record refuses the whole pack and leaves the store untouched', () => {
  const spoil = [
    (x) => ({ ...x, revision: 1 }), (x) => ({ ...x, state: 'draft' }), (x) => ({ ...x, reviewedAtMs: T + 5 }), (x) => ({ ...x, toM: NaN }),
    (x) => ({ ...x, extra: 1 }), () => null, (x) => ({ ...x, corridorId: 'x' }),
  ]
  for (let seed = 1; seed <= 100; seed++) {
    const r = rng(seed)
    const store = installed(...['alpha', 'bravo', 'delta'].map((siteId) => ({ ...site, siteId, revision: 3 })))
    const pack = shuffle(['alpha', 'bravo', 'delta', 'echo'].map((siteId) => ({ ...site, siteId, revision: 4 })), r)
    const target = pack.findIndex((x) => x.siteId !== 'echo')
    pack[target] = spoil[seed % spoil.length](pack[target])
    const before = JSON.stringify(store)
    assert.equal(ingest(store, pack, T).ok, false)
    assert.equal(JSON.stringify(store), before)
  }
})

test('property: after a withdrawal no older pack gives an advisory again', () => {
  const ride = (store) => {
    let state = initialState()
    let ahead = 0
    for (let i = 0; i < 30; i++) {
      const nowMs = T + i * 1000
      const r = decideCrossing({ nowMs, fix: { t: nowMs, m: 3500 + 10 * i, accuracy: 8, speed: 10 }, road: 'matched', corridorId, community: [], sites: store.records }, state)
      state = r.next
      if (r.decision.site.state === 'ahead') ahead++
    }
    return ahead
  }
  const packs = [1, 2, 3].map((revision) => file(installed({ ...site, revision, toM: 3950 + revision })))
  for (let seed = 1; seed <= 30; seed++) {
    let store = installed({ ...site, revision: 3, toM: 3953 })
    assert.ok(ride(store) > 0)
    store = withdraw(store, id, T).store
    for (const p of shuffle([...packs, ...packs], rng(seed))) {
      const r = importPack(store, p, T)
      assert.equal(r.reason, 'stale-revision')
    }
    assert.equal(ride(store), 0)
  }
})

test('no file undoes a withdrawal, also when another phone counted further', () => {
  // Phones A and B start equal. B edits twice and exports revision 3. A withdraws as revision 2.
  const b = file(installed({ ...site, revision: 3 }))
  const a = withdraw(installed(), id, T).store
  assert.deepEqual([importPack(a, b, T).reason, states(a)], ['withdrawn-here', [`${id}@2:withdrawn`]])
  // A withdrawal with a higher number may still arrive, and a person here may review it again.
  assert.ok(importPack(a, file(installed({ ...site, revision: 4, state: 'withdrawn' })), T).ok)
  assert.deepEqual(states(installDraft(saveDraft(a, draftFrom(site, a)).store, T).store), [`${id}@3:reviewed`])
  // The same crossing can come back in a file under a new id.
  assert.ok(importPack(a, file(installed({ ...site, siteId: `${id}-b` })), T).ok)
})

// ---------------------------------------------------------------- files
test('a pack survives a round trip and finds every changed character', () => {
  const store = installed(site, { ...site, siteId: 'demo-b', fromM: 3900.1, toM: 3950.0000000001, state: 'withdrawn', revision: 9 })
  const p = file(store)
  assert.deepEqual(importPack(emptyStore(), p, T).store.records, store.records)
  assert.ok(importPack(emptyStore(), JSON.stringify(JSON.parse(p), null, 2), T).ok, 'spacing does not matter')
  let silent = 0
  for (let i = 0; i < p.length; i++) {
    const c = p[i]
    const changed = p.slice(0, i) + (/\d/.test(c) ? String((Number(c) + 1) % 10) : c === 'x' ? 'y' : 'x') + p.slice(i + 1)
    if (parsePack(changed).ok) silent++
  }
  assert.equal(silent, 0)
})

test('checksum text is stable for the numbers that JSON can change', () => {
  assert.equal(crc32('123456789'), 'cbf43926')
  // -0 is stored as 0. Both are the same metre.
  const zero = installed({ ...site, fromM: -0, toM: 40 })
  const back = importPack(emptyStore(), file(zero), T)
  assert.ok(back.ok)
  assert.ok(ingest(zero, back.store.records, T).ok)
  assert.equal(isReview({ ...site, fromM: NaN }), false)
  // An infinite number cannot hide behind the null that JSON would write.
  assert.equal(parsePack(file(installed()).replace('"toM":3950', '"toM":1e999')).reason, 'invalid-review')
  for (const now of [NaN, 0.5]) assert.equal(parsePack(JSON.stringify(exportPack(installed(), now))).reason, 'bad-pack')
})

test('damaged, foreign and oversized files are refused with a reason', () => {
  const p = exportPack(installed(), T)
  const reason = (change) => parsePack(JSON.stringify({ ...p, ...change })).reason
  assert.equal(parsePack('').reason, 'not-json')
  assert.equal(parsePack(file(installed()).slice(0, -5)).reason, 'not-json')
  for (const x of ['null', '3', '[]', '"x"', '{}']) assert.equal(parsePack(x).reason, 'bad-pack')
  assert.equal(reason({ schema: 'roadrelay.site-pack/2' }), 'bad-pack')
  assert.equal(reason({ purpose: 'live' }), 'bad-pack')
  assert.equal(reason({ issuer: 'someone' }), 'bad-pack')
  assert.equal(reason({ corridorId: 'x' }), 'wrong-corridor')
  assert.equal(reason({ geometryVersion: 'x' }), 'wrong-geometry')
  assert.equal(reason({ sites: [] }), 'empty-pack')
  assert.equal(reason({ sites: [{ ...site, toM: 3949 }] }), 'checksum')
  assert.equal(reason({ sites: [null] }), 'invalid-review')
  assert.equal(reason({ checksum: '00000000' }), 'checksum')
  assert.equal(reason({ checksum: undefined }), 'checksum')
  assert.equal(parsePack(' '.repeat(maxPackBytes + 1)).reason, 'too-large')
  assert.equal(parsePack('é'.repeat(maxPackBytes / 2 + 1)).reason, 'too-large')
})

test('the largest inventory still fits in a pack this app accepts', () => {
  const store = installed(...Array.from({ length: reviewLimits.maxSites }, (_, i) => ({
    ...site, siteId: `s${i}`.padEnd(64, 'x'), fromM: 3900.123456789012 + i / 7, toM: 4000.123456789012 + i / 7,
    reason: 'limited-sight-distance', state: 'withdrawn', revision: reviewLimits.maxRevision,
  })))
  for (const text of [file(store), JSON.stringify(exportPack(store, T), null, 2)]) assert.ok(parsePack(text).ok, `${text.length} bytes`)
})

// ---------------------------------------------------------------- storage
const install = (s) => ingest(s, [site], T)
const remove = (s) => withdraw(s, id, T)

test('storage that is denied gives no reviews and no crash', () => {
  const repo = createRepository(() => {
    throw new DOMException('denied', 'SecurityError')
  })
  assert.deepEqual(repo.load(), { store: emptyStore(), status: 'unavailable' })
  assert.equal(repo.commitNow(install).reason, 'storage-unavailable')
  assert.equal(repo.reset(), false)
})

test('a full disk keeps the previous version, and a missing mirror is not an error', () => {
  let full = null
  const disk = memory((op, key) => {
    if (op === 'set' && full?.(key)) throw new DOMException('full', 'QuotaExceededError')
  })
  const repo = createRepository(() => disk)
  assert.ok(repo.commitNow(install).ok)
  full = (k) => k === repo.key
  const failed = repo.commitNow(remove)
  assert.deepEqual([failed.ok, failed.reason, states(failed.store)], [false, 'write-failed', [`${id}@1:reviewed`]])
  assert.deepEqual([repo.load().status, states(repo.load().store)], ['ready', [`${id}@1:reviewed`]])
  assert.equal(disk.map.get(`${repo.key}:mirror`), disk.map.get(repo.key), 'the mirror is put back')
  full = (k) => k !== repo.key
  assert.ok(repo.commitNow(remove).ok)
  assert.equal(disk.map.has(`${repo.key}:mirror`), false, 'no old mirror stays behind')
  assert.deepEqual(states(repo.load().store), [`${id}@2:withdrawn`])
})

test('a write that is silently cut short is found and undone', () => {
  let torn = 0
  const disk = memory((op, key) => (op === 'set' && !key.endsWith('mirror') && torn-- > 0 ? 'torn' : undefined))
  const repo = createRepository(() => disk)
  repo.commitNow(install)
  torn = 2
  assert.equal(repo.commitNow(remove).reason, 'write-failed')
  assert.deepEqual([repo.load().status, states(repo.load().store)], ['ready', [`${id}@1:reviewed`]])
  // Once is not enough to lose the change. It is written again.
  torn = 1
  assert.ok(repo.commitNow(remove).ok)
  assert.deepEqual([repo.load().status, states(repo.load().store)], ['ready', [`${id}@2:withdrawn`]])
})

test('when only one copy fits, the main copy gets the room', () => {
  const disk = memory()
  const repo = createRepository(() => disk)
  repo.commitNow(install)
  const limit = disk.map.get(repo.key).length + 700
  const plain = disk.setItem
  disk.setItem = (k, v) => {
    const others = [...disk.map].reduce((n, [key, value]) => n + (key === k ? 0 : value.length), 0)
    if (others + v.length > limit) throw new DOMException('full', 'QuotaExceededError')
    plain(k, v)
  }
  const more = Array.from({ length: 2 }, (_, i) => ({ ...site, siteId: `demo-${i}` }))
  assert.ok(repo.commitNow((s) => ingest(s, more, T)).ok)
  assert.equal(repo.load().store.records.length, 3)
  assert.equal(disk.map.has(`${repo.key}:mirror`), false)
})

test('a damaged main copy is recovered, and the next write repairs it', () => {
  const disk = memory()
  const repo = createRepository(() => disk)
  repo.commitNow(install)
  repo.commitNow(remove)
  for (const damage of ['{torn', 'null', '[]', '{"schema":"roadrelay.site-store/1","records":[{}],"draft":null,"lastSyncMs":null}']) {
    disk.map.set(repo.key, damage)
    assert.deepEqual([repo.load().status, states(repo.load().store)], ['recovered', [`${id}@2:withdrawn`]])
  }
  assert.equal(repo.commitNow((s) => importPack(s, file(installed()), T)).reason, 'stale-revision')
  assert.ok(repo.commitNow((s) => ingest(s, [{ ...site, revision: 3 }], T, 'this-phone')).ok)
  assert.equal(repo.load().status, 'ready')
  // Records are gone and the second copy is unreadable. That is damage, not a new phone.
  disk.map.delete(repo.key)
  disk.map.set(`${repo.key}:mirror`, '{torn')
  assert.equal(repo.load().status, 'corrupt')
})

test('when both copies are damaged nothing is written until a reset', () => {
  const disk = memory()
  const repo = createRepository(() => disk)
  repo.commitNow(install)
  repo.commitNow(remove)
  for (const k of [...disk.map.keys()]) disk.map.set(k, '{torn')
  assert.deepEqual([repo.load().status, repo.load().store.records], ['corrupt', []])
  // The withdrawal is lost, so an old pack must not be able to slip in.
  const r = repo.commitNow((s) => importPack(s, file(installed()), T))
  assert.deepEqual([r.ok, r.reason, r.store.records], [false, 'storage-corrupt', []])
  assert.ok(repo.reset())
  assert.equal(repo.load().status, 'empty')
  assert.ok(repo.commitNow(install).ok)
})

test('property: a crash at any storage step never brings a withdrawn review back', () => {
  let crashes = 0
  for (const recovered of [false, true])
    for (const mode of ['kill', 'torn', 'once'])
      for (let step = 0; step < 14; step++) {
        let armed = false
        let n = 0
        const disk = memory((op) => {
          if (!armed) return
          const now = n++
          if (mode === 'torn' && now === step && op === 'set') return 'torn'
          if (mode === 'once' ? now === step : mode === 'kill' && now >= step) throw Error('stopped')
          if (mode === 'torn' && now > step) throw Error('stopped')
        })
        const repo = createRepository(() => disk)
        repo.commitNow(install)
        if (recovered) disk.map.set(repo.key, '{torn')
        armed = true
        const r = repo.commitNow(remove)
        armed = false
        if (!r.ok) crashes++
        // Restart. Then damage the main copy, which makes the mirror decide.
        const label = `${mode} at ${step}, recovered ${recovered}`
        const first = repo.load()
        assert.ok(['ready', 'recovered'].includes(first.status), label)
        if (r.ok) assert.deepEqual(states(first.store), [`${id}@2:withdrawn`], label)
        const seen = first.store.records[0].state
        disk.map.set(repo.key, '{torn')
        const second = repo.load()
        if (seen === 'withdrawn') assert.ok(second.status === 'corrupt' || second.store.records[0].state === 'withdrawn', label)
      }
  assert.ok(crashes > 10)
})

test('two tabs that write in turn keep both changes', async () => {
  const disk = memory()
  const [a, b] = [createRepository(() => disk), createRepository(() => disk)]
  const other = { ...site, siteId: 'demo-b' }
  a.load()
  b.load()
  const results = await Promise.all([a.commit(install), b.commit((s) => ingest(s, [other], T)), a.commit(remove), b.commit(install)])
  assert.deepEqual(results.map((r) => r.reason ?? 'ok'), ['ok', 'ok', 'ok', 'stale-revision'])
  assert.deepEqual(states(b.load().store), [`demo-b@1:reviewed`, `${id}@2:withdrawn`])
  assert.deepEqual(a.load(), b.load())
})

test('a reset that stops half way does not leave a mirror that comes back', () => {
  const disk = memory((op, key) => {
    if (op === 'remove' && key === 'k') throw Error('stopped')
  })
  const repo = createRepository(() => disk, 'k')
  repo.commitNow(install)
  assert.equal(repo.reset(), false)
  assert.equal(disk.map.has('k:mirror'), false)
})

// ---------------------------------------------------------------- two people
const look = (part = {}) => ({ sees: 'blocked', direction: site.direction, fromM: site.fromM, toM: site.toM, ...part })
const drafted = (part = {}) => saveDraft(emptyStore(), draftFrom({ ...site, ...part }, emptyStore())).store

test('one person can install, but the record says so; two who agree say so too', () => {
  const alone = installDraft(drafted(), T).store
  assert.deepEqual(alone.people, { [`${id}@1`]: 1 })
  const both = installDraft(addLook(drafted(), look({ fromM: site.fromM + 10 })).store, T).store
  assert.deepEqual([both.people, both.looks, both.draft], [{ [`${id}@1`]: 2 }, undefined, null])
  assert.equal(both.records[0].fromM, site.fromM, 'the earlier answer is used unchanged')
  // The file format is the same, and it does not claim who checked.
  assert.equal(file(both), file(alone))
  assert.equal(importPack(emptyStore(), file(both), T).store.people, undefined)
})

test('people who differ block the installation, and a third settles it', () => {
  const wrong = { direction: -site.direction }
  const split = addLook(drafted(wrong), look()).store
  assert.equal(peopleSay(split).state, 'waiting')
  assert.equal(installDraft(split, T).reason, 'people-disagree')
  const settled = addLook(split, look()).store
  const r = installDraft(settled, T)
  assert.deepEqual([r.store.records[0].direction, r.store.people], [site.direction, { [`${id}@1`]: 2 }])
  assert.equal(addLook(settled, look()).reason, 'enough-looks')
  const none = addLook(addLook(drafted(), { sees: 'clear' }).store, { sees: 'clear' }).store
  assert.equal(installDraft(none, T).reason, 'people-disagree')
  assert.equal(addLook(addLook(drafted(), look()).store, look()).reason, 'enough-looks')
})

test('answers belong to one draft and survive only while it is unchanged', () => {
  const split = addLook(drafted(), { sees: 'clear' }).store
  assert.equal(saveDraft(split, draftFrom(site, split)).store.looks.length, 1)
  assert.equal(saveDraft(split, draftFrom({ ...site, toM: site.toM + 1 }, split)).store.looks, undefined)
  assert.equal(addLook(emptyStore(), look()).reason, 'not-installed')
  for (const bad of [null, 1, {}, { sees: 'maybe' }, look({ direction: 0 }), look({ fromM: 5, toM: 4 }), look({ toM: Number.NaN }), look({ note: 'x' }), { sees: 'clear', fromM: 1 }])
    assert.equal(addLook(drafted(), bad).reason, 'invalid-look')
})

test('stored answers are checked on the way in, and older stores without them still load', () => {
  const load = (value) => {
    const storage = memory()
    storage.map.set('k', JSON.stringify(value))
    return createRepository(() => storage, 'k').load().status
  }
  const split = addLook(drafted(), { sees: 'clear' }).store
  assert.equal(load(emptyStore()), 'ready')
  assert.equal(load(split), 'ready')
  assert.equal(load({ ...split, looks: [{ sees: 'maybe' }] }), 'corrupt')
  assert.equal(load({ ...split, looks: [look(), look(), look()] }), 'corrupt')
  assert.equal(load({ ...split, draft: null }), 'corrupt')
  assert.equal(load({ ...split, people: { x: 3 } }), 'corrupt')
})

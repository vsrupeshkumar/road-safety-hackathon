import { useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { reviewErrors, reviewLimits, reviewStatus, type ReviewStatus, type SiteReview } from './crossing.ts'
import {
  addLook, draftFrom, exportPack, importPack, installDraft, maxPackBytes, nextRevision, peopleKey, peopleSay, sameReview, saveDraft, withdraw,
  type Loaded, type Saved, type SiteStore, type Transition,
} from './crossingPack.ts'
import { CrossingLook, lookResult } from './CrossingLook.tsx'
import { dateTime, download, metres, profiles, reasonNames, refusalWords, towards, whole } from './CrossingWords.tsx'
import { demoSites } from './evaluate/crossing.ts'
import { lengthM } from './route.ts'

type Form = { direction: 1 | -1; from: string; to: string; reason: SiteReview['reason']; reviewed: string; expiry: string }
type Field = 'from' | 'to' | 'reviewed' | 'expiry'
export type Note = { ok: boolean; text: string } | null

// Review days start at 07:00 in Bhubaneswar, like the fixture.
const day = (ms: number) => new Date(ms + 5.5 * 3600_000).toISOString().slice(0, 10)
const instant = (date: string) => Date.parse(`${date}T07:00:00+05:30`)
const number = (text: string) => (text.trim() === '' ? Number.NaN : Number(text))
const toForm = (r: SiteReview): Form => ({
  direction: r.direction, from: String(r.fromM), to: String(r.toM), reason: r.reason,
  reviewed: day(r.reviewedAtMs), expiry: day(r.expiresAtMs),
})
const toReview = (f: Form, store: SiteStore): SiteReview =>
  draftFrom({
    ...demoSites[0], direction: f.direction, fromM: number(f.from), toM: number(f.to), reason: f.reason,
    reviewedAtMs: instant(f.reviewed), expiresAtMs: instant(f.expiry),
  }, store)

function problems(r: SiteReview, now: number): Partial<Record<Field, string>> {
  const codes = reviewErrors(r)
  const out: Partial<Record<Field, string>> = {}
  if (codes.includes('interval')) {
    if (!Number.isFinite(r.fromM) || r.fromM < 0 || r.fromM > lengthM) out.from = `Enter a number from 0 to ${whole(lengthM)}.`
    if (!Number.isFinite(r.toM) || r.toM < 0 || r.toM > lengthM) out.to = `Enter a number from 0 to ${whole(lengthM)}.`
    if (!out.from && !out.to)
      out.to = r.toM <= r.fromM
        ? 'The end must be farther along the road than the start.'
        : `Keep the length between ${reviewLimits.minLengthM} and ${reviewLimits.maxLengthM} m. This is a crossing, not a road.`
  }
  if (codes.includes('reviewedAtMs')) out.reviewed = 'Choose the date of the review.'
  else if (r.reviewedAtMs > now) out.reviewed = 'This is later than the rehearsal clock. A review cannot be from the future.'
  if (codes.includes('expiresAtMs')) out.expiry = 'Choose an expiry date.'
  else if (codes.includes('expiry-before-review')) out.expiry = 'The expiry must be after the review date.'
  else if (codes.includes('validity-too-long')) out.expiry = 'A review can last 180 days at most.'
  else if (r.expiresAtMs <= now) out.expiry = 'This date has already passed on the rehearsal clock.'
  return out
}

const statusWords: Record<ReviewStatus, string> = {
  valid: 'Valid now',
  expired: 'Expired',
  withdrawn: 'Withdrawn here',
  future: 'Starts later',
  draft: 'Draft',
  invalid: 'Not usable',
}
const peopleWords = (n: 1 | 2 | undefined) => (n === 2 ? 'Two people, separately' : n === 1 ? 'One person only' : 'Not stated in the file')
const storageWords: Partial<Record<Loaded['status'], string>> = {
  unavailable: 'This browser blocks storage. You can read this page, but nothing can be saved or installed.',
  corrupt: 'The saved reviews were damaged and could not be read. No review is installed on this phone.',
  recovered: 'The main saved copy was damaged. These reviews come from the backup copy.',
}

function Card({ r, status, title, people }: { r: SiteReview; status: ReviewStatus; title: string; people?: string }) {
  return (
    <article className="cxRecord" data-status={status}>
      <h4>{title}</h4>
      <p className="cxRecordState">{statusWords[status]}</p>
      <dl>
        <div><dt>Stretch</dt><dd>{metres(r.fromM, r.toM)}</dd></div>
        <div><dt>Approach</dt><dd>{towards(r.direction)}</dd></div>
        <div><dt>Reason</dt><dd>{reasonNames[r.reason]}</dd></div>
        <div><dt>Revision</dt><dd>{r.revision}</dd></div>
        {people ? <div><dt>Checked by</dt><dd>{people}</dd></div> : null}
        <div><dt>Reviewed</dt><dd>{dateTime(r.reviewedAtMs)}</dd></div>
        <div><dt>Valid until</dt><dd>{dateTime(r.expiresAtMs)}</dd></div>
      </dl>
    </article>
  )
}

export function CrossingSite({
  loaded, now, count, commit, clear, note, setNote, see,
}: {
  loaded: Loaded
  /** Rehearsal clock, UTC ms. Never the clock of this computer. */
  now: number
  count: number
  commit: (change: (s: SiteStore) => Transition) => Promise<Saved>
  clear: () => boolean
  note: Note
  setNote: (n: Note) => void
  see: () => void
}) {
  const { store, status } = loaded
  const siteId = demoSites[0].siteId
  const [form, setForm] = useState<Form>(() => toForm(store.draft ?? store.records.find((r) => r.siteId === siteId) ?? demoSites[0]))
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})
  const [looking, setLooking] = useState(false)
  const busy = useRef(false)
  const file = useRef<HTMLInputElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const { draft, records } = store
  const current = toReview(form, store)
  const saved = !!draft && sameReview({ ...draft, revision: 1 }, { ...current, revision: 1 })
  const held = records.find((r) => r.siteId === siteId)
  const said = store.looks?.length ? peopleSay(store) : null
  const canLook = saved && (!said || said.state === 'waiting')
  const canInstall = saved && (!said || said.state === 'agreed')
  const installed = !!held && held.state === 'reviewed' && sameReview({ ...held, state: 'draft', revision: 1 }, { ...current, revision: 1 })
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }))

  async function run(change: (s: SiteStore) => Transition, done: (s: Extract<Saved, { ok: true }>) => string, failed: string) {
    if (busy.current) return
    busy.current = true
    const result = await commit(change)
    busy.current = false
    setNote(
      result.ok
        ? { ok: true, text: done(result) }
        : { ok: false, text: `${failed} ${refusalWords[result.reason]}` },
    )
  }
  const save = () => {
    const found = problems(current, now)
    setErrors(found)
    const first = (['from', 'to', 'reviewed', 'expiry'] as const).find((k) => found[k])
    if (first) {
      formRef.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus()
      setNote({ ok: false, text: 'Draft not saved. Correct the marked field.' })
      return
    }
    run((s) => saveDraft(s, toReview(form, s)), () => 'Draft saved. A draft warns no one until you mark it reviewed.', 'Draft not saved.')
  }
  const restore = () =>
    run(
      (s) => {
        const old = s.records.find((r) => r.siteId === siteId)
        if (!old) return { ok: false, reason: 'not-installed' }
        // Same content, newer revision. A draft being written stays untouched.
        const saved = saveDraft({ ...s, draft: null, looks: undefined }, draftFrom(old, s))
        const next = saved.ok ? installDraft(saved.store, now) : saved
        return next.ok ? { ...next, store: { ...next.store, draft: s.draft, looks: s.looks } } : next
      },
      (r) => `Restored on this phone as revision ${r.store.records.find((x) => x.siteId === siteId)?.revision}.`,
      'Not restored.',
    )
  const take = async (f: File | undefined) => {
    if (!f) return
    if (file.current) file.current.value = ''
    if (f.size > maxPackBytes) return setNote({ ok: false, text: `Pack not imported. ${refusalWords['too-large']}` })
    const text = await f.text().catch(() => null)
    if (text === null) return setNote({ ok: false, text: 'Pack not imported. The file could not be read.' })
    run(
      (s) => importPack(s, text, now),
      (r) => (r.changed.length ? `Pack imported. ${r.changed.length} ${r.changed.length === 1 ? 'review' : 'reviews'} updated on this phone.` : 'Nothing new. This phone already holds these revisions.'),
      'Pack not imported. Nothing changed.',
    )
  }
  const field = (name: Field, label: string, type: 'number' | 'date') => (
    <div className="cxField">
      <label htmlFor={`cx-${name}`}>{label}</label>
      <input
        id={`cx-${name}`} name={name} type={type} value={form[name]}
        inputMode={type === 'number' ? 'decimal' : undefined} step={type === 'number' ? 'any' : undefined}
        aria-invalid={errors[name] ? true : undefined}
        aria-describedby={errors[name] ? `cx-${name}-error` : undefined}
        onChange={(e) => set(name, e.target.value)}
      />
      {errors[name] ? <p id={`cx-${name}-error`} className="cxError">{errors[name]}</p> : null}
    </div>
  )
  return (
    <section className="cxSitePanel" aria-labelledby="cxSiteTitle">
      <h2 id="cxSiteTitle" tabIndex={-1}>Check the site while parked</h2>
      <p className="cxLead">
        Some crossings stay hard to see all year. One person can look at the place, write down what blocks the view, and
        save that on the phone. A second person should then look too, without seeing the first answer. Do this parked or at a desk, never while riding.
      </p>
      {storageWords[status] ? <p className="cxStorage" data-status={status}>{storageWords[status]}</p> : null}
      <div className="cxSiteGrid">
        {looking && draft ? (
          <CrossingLook
            draft={draft} person={(store.looks?.length ?? 0) + 2}
            stop={() => setLooking(false)}
            save={(look) => {
              setLooking(false)
              run((s) => addLook(s, look), (r) => `Answer saved. ${lookResult(peopleSay(r.store), draft, r.store.looks ?? [])}`, 'Answer not saved.')
            }}
          />
        ) : (
        <form
          ref={formRef} noValidate
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <p className="cxNote">Made-up example. No one has surveyed this place.</p>
          <fieldset className="cxChoice">
            <legend>Riders coming from</legend>
            {([1, -1] as const).map((d) => (
              <label key={d}>
                <input type="radio" name="direction" checked={form.direction === d} onChange={() => set('direction', d)} />
                <span>{towards(d)}</span>
              </label>
            ))}
          </fieldset>
          <div className="cxPair">
            {field('from', 'From (metres)', 'number')}
            {field('to', 'To (metres)', 'number')}
          </div>
          <fieldset className="cxChoice">
            <legend>What is wrong</legend>
            {(Object.keys(reasonNames) as SiteReview['reason'][]).map((k) => (
              <label key={k}>
                <input type="radio" name="reason" checked={form.reason === k} onChange={() => set('reason', k)} />
                <span>{reasonNames[k]}</span>
              </label>
            ))}
          </fieldset>
          <div className="cxPair">
            {field('reviewed', 'Reviewed on', 'date')}
            {field('expiry', 'Expires on', 'date')}
          </div>
          <p className="cxNote">
            Source: synthetic review. Dates count from 07:00 in Bhubaneswar and use the rehearsal clock, now{' '}
            <b>{dateTime(now)}</b>, not the clock of this device.
          </p>
          <div className="cxRow">
            <button type="submit" className="btn">Save draft</button>
            <button
              type="button" className="btn dark" // Stays focusable, so the keyboard does not lose its place when the state changes.
              aria-disabled={canInstall ? undefined : true} aria-describedby="cxInstallHint"
              onClick={() => canInstall && run((s) => installDraft(s, now), (r) => `Installed on this phone as revision ${r.store.records.find((x) => x.siteId === siteId)?.revision}.`, 'Not installed.')}
            >
              Mark reviewed and install
            </button>
            <button
              type="button" className="btn" aria-disabled={canLook ? undefined : true} aria-describedby="cxInstallHint"
              onClick={() => {
                if (!canLook) return
                setNote(null)
                setLooking(true)
              }}
            >
              {said ? 'Ask a third person' : 'Ask a second person'}
            </button>
          </div>
          <p id="cxInstallHint" className="cxNote">
            {saved && said ? lookResult(said, draft, store.looks ?? []) : saved ? 'The draft is saved. Ask a second person to look too, or install it as one person’s view.' : draft ? 'You changed the form. Save the draft again before installing.' : installed ? 'This version is installed. Change the form to write a newer one.' : 'Save the draft first, then install it.'}
          </p>
        </form>
        )}
        <div className="cxHeld">
          <h3>On this phone</h3>
          {looking ? <p className="cxEmpty">The first answer is hidden until this person has answered.</p> : null}
          {draft && !looking ? <Card r={draft} status="draft" title="Draft, not installed" /> : null}
          {looking ? null : records.map((r) => (
            <Card key={r.siteId} r={r} status={reviewStatus(r, now)} people={r.state === 'withdrawn' ? undefined : peopleWords(store.people?.[peopleKey(r)])} title={r.siteId === siteId ? 'Installed review' : `Installed review, ${r.siteId}`} />
          ))}
          {!draft && !records.length ? <p className="cxEmpty">No review yet. Save the example on this page to start.</p> : null}
          <p>
            Riders’ reports: <b>{profiles(count)}</b>. A review adds no votes.
          </p>
          {note ? (
            <p className="cxNoteBox" data-ok={note.ok}>
              <b>{note.ok ? 'Done.' : 'Not done.'}</b> {note.text}{' '}
              {note.ok && records.length ? (
                <button type="button" className="cxLink" onClick={see}>See the answer</button>
              ) : null}
            </p>
          ) : null}
          {looking ? null : <div className="cxRow">
            {held?.state === 'withdrawn' ? (
              <button type="button" className="btn" onClick={restore}>Restore as revision {nextRevision(store, siteId)}</button>
            ) : (
              <button
                type="button" className="btn" disabled={!held}
                onClick={() => run((s) => withdraw(s, siteId, now), (r) => `Withdrawn on this phone as revision ${r.store.records.find((x) => x.siteId === siteId)?.revision}.`, 'Not withdrawn.')}
              >
                Withdraw on this phone
              </button>
            )}
            <button
              type="button" className="btn" disabled={!records.length}
              onClick={() => {
                download('roadrelay-site-pack.json', JSON.stringify(exportPack(store, now), null, 1))
                setNote({ ok: true, text: 'Pack file created. Your browser decides where it is saved.' })
              }}
            >
              <Download aria-hidden="true" /> Export pack
            </button>
            <label className="btn cxFile">
              <Upload aria-hidden="true" /> Import pack
              <input ref={file} type="file" accept=".json,application/json" onChange={(e) => take(e.target.files?.[0])} />
            </label>
            <button
              type="button" className="btn"
              onClick={() => {
                const ok = clear()
                if (ok) {
                  setForm(toForm(demoSites[0]))
                  setErrors({})
                }
                setNote(ok ? { ok, text: 'Rehearsal data cleared from this phone.' } : { ok, text: `Not cleared. ${refusalWords['storage-unavailable']}` })
              }}
            >
              Clear rehearsal data
            </button>
          </div>}
          <dl className="cxFacts">
            <div><dt>Last change received</dt><dd>{store.lastSyncMs === null ? 'None yet' : dateTime(store.lastSyncMs)}</dd></div>
            <div><dt>Newer version elsewhere</dt><dd>No way to know until a pack is imported</dd></div>
          </dl>
          <p className="cxNote">An offline phone cannot learn about a withdrawal it has not received. That is why every review expires. Clearing the rehearsal data also forgets withdrawals.</p>
        </div>
      </div>
    </section>
  )
}

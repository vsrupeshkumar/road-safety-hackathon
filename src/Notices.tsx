import { useEffect, useState } from 'react'
import { ShareButton } from './ShareButton.tsx'
import {
  type Parsed,
  clockText,
  dayText,
  describe,
  hazardLabel,
  noticeShare,
  parse,
  stateAt,
} from './notice.ts'

const key = 'roadrelay:notices:1'
type Saved = { id: string; text: string; at: number }

function load(): Saved[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(v)
      ? v.filter((x) => x && typeof x.id === 'string' && typeof x.text === 'string').slice(0, 20)
      : []
  } catch {
    return []
  }
}

// Written for the demo. It is not a real notice. The dates move with today so it is always live.
function sampleText(now: number) {
  const f = (ms: number) =>
    new Date(ms + 19800000).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    })
  return `Traffic Police notice: the Riverside underpass at Lakeview Chowk will stay closed from ${f(now - 86400000)} to ${f(now + 9 * 86400000)} for drainage repair. Riders should use the service road via Mill Road instead.`
}

function Card({ s, now, remove }: { s: Saved; now: number; remove: () => void }) {
  const p: Parsed = parse(s.text, s.at)
  const st = stateAt(p, now)
  const live = st.kind === 'active'
  return (
    <li className="notice" data-state={st.kind}>
      <div className="noticeHead">
        <b>{hazardLabel[p.hazard]}</b>
        <span className="chip" data-level={p.severity === 'High' ? 'red' : 'orange'}>
          {p.severity}
        </span>
        <span className="state" data-live={live}>
          {describe(p, now)}
        </span>
      </div>
      <p className="hint">
        {p.start !== undefined && p.end !== undefined
          ? `${dayText(p.start)} to ${dayText(p.end)}${p.hours ? `, ${clockText(p.hours.from)} to ${clockText(p.hours.to)} each day` : ''}`
          : 'Dates not found'}
        {p.places.length ? ` · ${p.places.slice(0, 3).join(', ')}` : ''}
      </p>
      {p.notes.map((n) => (
        <p key={n} className="hint warn">
          {n}
        </p>
      ))}
      <div className="actions">
        <ShareButton text={() => noticeShare(p, Date.now())} label="Share" />
        <button
          type="button"
          className="btn"
          onClick={remove}
          aria-label={`Remove ${hazardLabel[p.hazard]}`}
        >
          Remove
        </button>
      </div>
    </li>
  )
}

export function Notices() {
  const [items, setItems] = useState<Saved[]>(load)
  const [text, setText] = useState('')
  const [now, setNow] = useState(Date.now())
  const [msg, setMsg] = useState('')
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(t)
  }, [])
  function persist(next: Saved[]) {
    setItems(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      /* Keep it in memory. */
    }
  }
  function add() {
    const t = text.trim()
    if (t.length < 20) return setMsg('Paste the whole notice. It looks too short.')
    const p = parse(t, Date.now())
    if (p.confidence === 'low')
      setMsg(
        'Could not find dates in this notice, so it will not be used for warnings. Showing it anyway.',
      )
    else setMsg(`Added. ${describe(p, Date.now())}.`)
    persist(
      [{ id: crypto.randomUUID(), text: t.slice(0, 4000), at: Date.now() }, ...items].slice(0, 20),
    )
    setText('')
  }
  // Drop notices that ended more than a day ago.
  const shown = items.filter((s) => {
    const p = parse(s.text, s.at)
    return !(p.end !== undefined && now - p.end > 86400000)
  })
  return (
    <div className="page">
      <h1>Road notices</h1>
      <p className="lede">
        Paste a traffic notice. We read the dates and hours and tell you when it is in force, and
        when it ends. A closure that ends on the 21st stops warning on the 21st.
      </p>
      <section className="panel" aria-label="Add a notice">
        <label htmlFor="notice-text" className="fieldLabel">
          Notice text
        </label>
        <textarea
          id="notice-text"
          rows={5}
          value={text}
          placeholder="Paste a closure or diversion notice here"
          onChange={(e) => setText(e.target.value)}
        />
        <div className="actions">
          <button type="button" className="btn dark" onClick={add}>
            Read notice
          </button>
          <button type="button" className="btn" onClick={() => setText(sampleText(Date.now()))}>
            Try an example
          </button>
        </div>
        <p role="status" className="hint">
          {msg}
        </p>
      </section>
      <section aria-label="Saved notices">
        <h2>Your notices</h2>
        {shown.length === 0 ? (
          <p className="empty">Nothing here yet. Paste a notice above.</p>
        ) : (
          <ul className="noticeList">
            {shown.map((s) => (
              <Card
                key={s.id}
                s={s}
                now={now}
                remove={() => persist(items.filter((x) => x.id !== s.id))}
              />
            ))}
          </ul>
        )}
      </section>
      <p className="hint">
        The reader uses plain rules, not guesswork. It shows what it understood so you can check it
        against the original. It never makes up a date, and it never warns from a notice whose dates
        it cannot read. Notices stay on this phone.
      </p>
    </div>
  )
}

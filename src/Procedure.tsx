import { Copy, LocateFixed, Phone } from 'lucide-react'
import { useState } from 'react'
import { save, useAccount } from './account.ts'
import { procedureEntry } from './history.ts'
import {
  type Procedure as Proc,
  checked,
  emergencyNumbers,
  procedures,
  sourceById,
  sources,
} from './procedure.ts'

const storeKey = 'roadrelay:procedure:1'
type Done = Record<string, string[]>

function load(): Done {
  try {
    const raw = JSON.parse(localStorage.getItem(storeKey) ?? '{}')
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  } catch {
    return {}
  }
}

const shortName = (id: string) => (sourceById(id)?.publisher ?? id).split(/[,(]/)[0].trim()

// One reading of the phone's position, on request. Nothing is kept or sent anywhere.
function Position() {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  function find() {
    setCopied(false)
    if (!('geolocation' in navigator)) return setText('This browser cannot find your position.')
    setBusy(true)
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setBusy(false)
        setText(
          `${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)} (within ${Math.round(p.coords.accuracy)} m)`,
        )
      },
      (e) => {
        setBusy(false)
        setText(
          e.code === 1
            ? 'Location is blocked. Allow it in site settings, or read a kilometre stone.'
            : 'Could not get a position. Look for a kilometre stone or landmark.',
        )
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
    )
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(text.split(' (')[0])
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }
  return (
    <div className="position">
      <button type="button" className="btn" onClick={find} disabled={busy}>
        <LocateFixed /> {busy ? 'Finding you…' : 'Show my position'}
      </button>
      {text && (
        <p role="status" className="live">
          {text}
        </p>
      )}
      {text && /^-?\d/.test(text) && (
        <button type="button" className="btn" onClick={copy}>
          <Copy /> {copied ? 'Copied' : 'Copy coordinates'}
        </button>
      )}
    </div>
  )
}

function Steps({
  proc,
  done,
  toggle,
}: {
  proc: Proc
  done: string[]
  toggle: (id: string) => void
}) {
  return (
    <ol className="steps">
      {proc.steps.map((s) => (
        <li key={s.id} data-done={done.includes(s.id)}>
          <label className="check">
            <input type="checkbox" checked={done.includes(s.id)} onChange={() => toggle(s.id)} />
            <span>{s.text}</span>
          </label>
          <p>{s.detail}</p>
          {s.id === 'where' && <Position />}
          <p className="from">
            {s.from.length ? (
              <>
                Source:{' '}
                {s.from.map((id, i) => (
                  <span key={id}>
                    {i > 0 && ', '}
                    <a href={`#src-${id}`}>{shortName(id)}</a>
                  </span>
                ))}
              </>
            ) : (
              <em>Our own design choice. No outside source.</em>
            )}
          </p>
        </li>
      ))}
    </ol>
  )
}

export function Procedure() {
  const account = useAccount()
  const [which, setWhich] = useState(procedures[0].id)
  const [done, setDone] = useState<Done>(load)
  const [note, setNote] = useState('')
  const proc = procedures.find((p) => p.id === which) ?? procedures[0]
  const mine = done[proc.id] ?? []

  function toggle(id: string) {
    setNote('')
    setDone((cur) => {
      const list = cur[proc.id] ?? []
      const next = {
        ...cur,
        [proc.id]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id],
      }
      try {
        localStorage.setItem(storeKey, JSON.stringify(next))
      } catch {
        /* Ticks stay in memory for this visit. */
      }
      return next
    })
  }
  async function record() {
    const result = await save(
      procedureEntry(proc.id, proc.title, proc.steps.length, mine.length, Date.now()),
    )
    setNote(
      result === 'saved'
        ? 'Saved to your history.'
        : result === 'waiting'
          ? 'Offline. It will upload when you reconnect.'
          : result === 'guest'
            ? 'Sign in on the Account page to keep a record.'
            : 'The server refused this entry.',
    )
  }

  return (
    <section className="procedurePage" aria-label="Procedure">
      <h1>What to do, step by step</h1>
      <p className="lede">
        Three short procedures. Each step names where it comes from, or says it is our own choice.
        This is a checklist, not legal or medical advice. In an emergency call first.
      </p>
      <ul className="numbers" aria-label="Emergency numbers">
        {emergencyNumbers.map((n) => (
          <li key={n.number}>
            <a className="btn dark" href={`tel:${n.number}`}>
              <Phone /> {n.number}
            </a>
            <span>{n.label}</span>
          </li>
        ))}
      </ul>
      <fieldset className="seg">
        <legend className="srOnly">Choose a procedure</legend>
        {procedures.map((p) => (
          <button
            type="button"
            key={p.id}
            aria-pressed={which === p.id}
            onClick={() => setWhich(p.id)}
          >
            {p.title}
          </button>
        ))}
      </fieldset>
      <article className="card procedureCard" aria-label={proc.title}>
        <header>
          <h2>{proc.title}</h2>
          <p>For: {proc.who}</p>
          <p role="status" className="progress">
            {mine.length} of {proc.steps.length} steps checked
          </p>
        </header>
        <Steps proc={proc} done={mine} toggle={toggle} />
        <div className="procedureTools">
          <button type="button" className="btn dark" onClick={record}>
            Save this review
          </button>
          <span className="hint">
            {account.user
              ? `Saves to ${account.user.name}’s history.`
              : 'Sign in to keep a record.'}
          </span>
          <p role="status" className="hint">
            {note}
          </p>
        </div>
      </article>
      <section className="card sourceList" aria-label="Sources">
        <h2>Sources</h2>
        <p className="hint">
          Opened and read on {checked}. We paraphrase. Check the original before relying on it.
        </p>
        <ul>
          {sources.map((s) => (
            <li key={s.id} id={`src-${s.id}`}>
              <a href={s.url} target="_blank" rel="noreferrer">
                {s.title}
              </a>
              <span>{s.publisher}</span>
              <p>{s.used}</p>
            </li>
          ))}
        </ul>
      </section>
    </section>
  )
}

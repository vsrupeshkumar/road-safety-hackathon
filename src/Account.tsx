import { Download, Eye, EyeOff, LogOut } from 'lucide-react'
import { ShareButton } from './ShareButton.tsx'
import { type FormEvent, useCallback, useEffect, useId, useState } from 'react'
import {
  type Entry,
  type Kind,
  type User,
  clearHistory,
  deleteAccount,
  exportData,
  list,
  login,
  logout,
  register,
  remove,
  save,
  useAccount,
} from './account.ts'
import type { Cases } from './cases.ts'
import { caseEntry, diaryText, kindLabel, summary } from './history.ts'

const minLength = 15

function Password({
  label,
  value,
  set,
  fresh,
  hint,
}: {
  label: string
  value: string
  set: (v: string) => void
  fresh?: boolean
  hint?: string
}) {
  const id = useId()
  const [shown, show] = useState(false)
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="reveal">
        <input
          id={id}
          type={shown ? 'text' : 'password'}
          value={value}
          onChange={(e) => set(e.target.value)}
          autoComplete={fresh ? 'new-password' : 'current-password'}
          aria-describedby={hint ? `${id}-hint` : undefined}
          required
        />
        <button
          type="button"
          className="icon"
          aria-label={shown ? 'Hide password' : 'Show password'}
          aria-pressed={shown}
          onClick={() => show(!shown)}
        >
          {shown ? <EyeOff /> : <Eye />}
        </button>
      </div>
      {hint && (
        <p className="hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
    </div>
  )
}

function Gate({ offline }: { offline: boolean }) {
  const [mode, setMode] = useState<'in' | 'new'>('in')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const nameId = useId()
  const emailId = useId()
  const length = [...password].length
  const fresh = mode === 'new'

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    const result = fresh
      ? await register({ name, email, password, consent })
      : await login(email, password)
    setBusy(false)
    if (!result.ok) setError(result.error)
  }
  return (
    <div className="gate">
      <form
        className="card gateForm"
        onSubmit={submit}
        aria-label={fresh ? 'Create account' : 'Sign in'}
      >
        <fieldset className="seg">
          <legend className="srOnly">Choose</legend>
          <button type="button" aria-pressed={!fresh} onClick={() => setMode('in')}>
            Sign in
          </button>
          <button type="button" aria-pressed={fresh} onClick={() => setMode('new')}>
            Create account
          </button>
        </fieldset>
        {fresh && (
          <div className="field">
            <label htmlFor={nameId}>Your name</label>
            <input
              id={nameId}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              maxLength={60}
              required
            />
          </div>
        )}
        <div className="field">
          <label htmlFor={emailId}>Email</label>
          <input
            id={emailId}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
            required
          />
        </div>
        <Password
          label="Password"
          value={password}
          set={setPassword}
          fresh={fresh}
          hint={
            fresh
              ? `${length} of ${minLength} characters. A few random words work well. No symbols or digits needed.`
              : undefined
          }
        />
        {fresh && (
          <fieldset className="notice-box">
            <legend>What we keep</legend>
            <ul>
              <li>Your name, your email and a salted scrypt hash of your password.</li>
              <li>
                History you choose to save: trip scores, evidence-pack digests, case changes and
                procedure reviews.
              </li>
              <li>
                Never your GPS track, video or contacts. Your network address is held in memory to
                slow down password guessing and is not stored.
              </li>
              <li>
                You can download or delete everything from this page at any time. Riders under 18
                need a parent to create the account.
              </li>
            </ul>
            <label className="check">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              I have read this and agree to it
            </label>
          </fieldset>
        )}
        {error && (
          <p role="alert" className="problem">
            {error}
          </p>
        )}
        {offline && (
          <p role="status" className="hint">
            You look offline. The app still works as a guest.
          </p>
        )}
        <button
          type="submit"
          className="btn dark"
          disabled={busy || (fresh && (length < minLength || !consent))}
        >
          {busy ? 'Please wait' : fresh ? 'Create account' : 'Sign in'}
        </button>
      </form>
      <aside className="gateSide">
        <h2>You do not need an account to ride</h2>
        <p>
          The ride monitor, hazard desk, group relay and Live GPS all work as a guest, offline too.
          An account only keeps your history, so it follows you to another phone.
        </p>
        <h3>Saved when you sign in</h3>
        <ul>
          <li>Trip scores you choose to save</li>
          <li>Evidence-pack digests, so you can check a file later</li>
          <li>Each change to a hazard case: sent, repair claimed, verified fixed</li>
          <li>Procedure reviews</li>
        </ul>
        <h3>Stays on your phone</h3>
        <ul>
          <li>Your live position and GPS track</li>
          <li>Group codes and relay messages</li>
          <li>The evidence pack file itself</li>
        </ul>
        <a className="btn" href="#procedure">
          Read the emergency procedure
        </a>
      </aside>
    </div>
  )
}

const kinds: (Kind | '')[] = ['', 'trip', 'evidence', 'case', 'procedure']

function History({ user }: { user: User }) {
  const [kind, setKind] = useState<Kind | ''>('')
  const [items, setItems] = useState<Entry[]>([])
  const [more, setMore] = useState(false)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [note, setNote] = useState('')
  const [sure, setSure] = useState(false)

  const load = useCallback(async () => {
    setState('loading')
    try {
      const page = await list({ kind: kind || undefined })
      setItems(page.items)
      setMore(page.more)
      setState('ready')
    } catch {
      setState('failed')
    }
  }, [kind])
  useEffect(() => {
    void load()
  }, [load, user.id])

  async function older() {
    const last = items.at(-1)
    if (!last) return
    try {
      const page = await list({ kind: kind || undefined, before: last })
      setItems((cur) => [...cur, ...page.items])
      setMore(page.more)
    } catch {
      setNote('Could not load older entries.')
    }
  }
  async function drop(entry: Entry) {
    await remove(entry.id)
    setItems((cur) => cur.filter((e) => e.id !== entry.id))
    setNote(`Deleted “${entry.title}”.`)
  }
  async function backup() {
    let cases: Cases = {}
    try {
      cases = JSON.parse(localStorage.getItem('roadrelay:cases:1') ?? '{}')
    } catch {
      cases = {}
    }
    const live = Object.values(cases).filter((c) => c.status !== 'Open')
    if (!live.length) return setNote('No cases on this phone yet. Send one from the Hazard desk.')
    const results = await Promise.all(live.map((c) => save(caseEntry(c, Date.now()))))
    const done = results.filter((r) => r === 'saved').length
    setNote(
      `Saved ${done} of ${live.length} cases${done < live.length ? '. The rest are waiting or were refused.' : '.'}`,
    )
    void load()
  }
  async function download() {
    try {
      const text = await exportData()
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
      a.download = 'roadrelay-my-data.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      setNote('Downloaded everything we hold about this account.')
    } catch {
      setNote('Could not download. Check your connection.')
    }
  }
  async function wipe() {
    if (!sure) return setSure(true)
    const n = await clearHistory()
    setSure(false)
    setItems([])
    setMore(false)
    setNote(`Cleared ${n} saved ${n === 1 ? 'entry' : 'entries'}.`)
  }

  return (
    <section className="card historyBox" aria-label="Saved history">
      <div className="historyHead">
        <h2>Saved history</h2>
        <fieldset className="seg">
          <legend className="srOnly">Show</legend>
          {kinds.map((k) => (
            <button
              type="button"
              key={k || 'all'}
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
            >
              {k ? kindLabel[k] : 'All'}
            </button>
          ))}
        </fieldset>
      </div>
      {state === 'loading' && <p role="status">Loading…</p>}
      {state === 'failed' && (
        <p role="alert" className="problem">
          Could not load history.{' '}
          <button type="button" className="linkish" onClick={load}>
            Try again
          </button>
        </p>
      )}
      {state === 'ready' && items.length === 0 && (
        <p className="empty">
          Nothing saved yet. Save a trip score or evidence pack from the Event log, or back up your
          cases below.
        </p>
      )}
      <ul className="historyList">
        {items.map((e) => (
          <li key={e.id}>
            <span className="tag" data-kind={e.kind}>
              {kindLabel[e.kind]}
            </span>
            <div>
              <strong>{e.title}</strong>
              <span>{summary(e)}</span>
              <time dateTime={new Date(e.at).toISOString()}>
                {new Date(e.at).toLocaleString('en-IN', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </time>
            </div>
            <button
              type="button"
              className="btn"
              aria-label={`Delete ${e.title}`}
              onClick={() => drop(e)}
            >
              Delete
            </button>
          </li>
        ))}
      </ul>
      {more && (
        <button type="button" className="btn" onClick={older}>
          Show older
        </button>
      )}
      <div className="historyTools">
        <ShareButton
          label="Share my ride diary"
          text={() => diaryText(items, user.name, Date.now())}
        />
        <button type="button" className="btn" onClick={backup}>
          Save my cases here
        </button>
        <button type="button" className="btn" onClick={wipe}>
          {sure ? 'Press again to clear all history' : 'Clear history'}
        </button>
      </div>
      <details className="techCopy">
        <summary>Your data and privacy</summary>
        <p className="hint">
          You can take a full copy of what we hold, as a file. It is for you or a lawyer, not for
          day-to-day use.
        </p>
        <button type="button" className="btn" onClick={download}>
          <Download /> Get a copy of my data
        </button>
      </details>
      <p role="status" className="hint">
        {note}
      </p>
    </section>
  )
}

function Signed({ user, offline, waiting }: { user: User; offline: boolean; waiting: number }) {
  const [asking, ask] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const id = useId()
  async function erase(e: FormEvent) {
    e.preventDefault()
    const result = await deleteAccount(password)
    if (!result.ok) setError(result.error)
  }
  return (
    <div className="signed">
      <section className="card who" aria-label="Your account">
        <div>
          <h2>{user.name}</h2>
          <p>{user.email}</p>
          <p className="hint">
            Member since{' '}
            {new Date(user.created).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
          </p>
        </div>
        <button type="button" className="btn" onClick={() => void logout()}>
          <LogOut /> Sign out
        </button>
        {offline && (
          <p role="status" className="hint">
            Offline. New saves wait on this phone and go up when you reconnect.
          </p>
        )}
        {waiting > 0 && (
          <p role="status" className="hint">
            {waiting} {waiting === 1 ? 'entry is' : 'entries are'} waiting to upload.
          </p>
        )}
      </section>
      <History user={user} />
      <section className="card erase" aria-label="Delete account">
        <h2>Delete this account</h2>
        <p>
          Removes your name, email, password hash, every session and all saved history, at once.
          Things you saved on your phone stay on your phone.
        </p>
        {asking ? (
          <form onSubmit={erase}>
            <div className="field">
              <label htmlFor={id}>Password, to confirm</label>
              <input
                id={id}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            {error && (
              <p role="alert" className="problem">
                {error}
              </p>
            )}
            <button type="submit" className="btn dark">
              Delete account and all history
            </button>{' '}
            <button type="button" className="btn" onClick={() => ask(false)}>
              Keep my account
            </button>
          </form>
        ) : (
          <button type="button" className="btn" onClick={() => ask(true)}>
            Delete account…
          </button>
        )}
      </section>
    </div>
  )
}

export function Account() {
  const account = useAccount()
  return (
    <section className="accountPage" aria-label="Account">
      <h1>{account.user ? 'Your account' : 'Sign in to keep your history'}</h1>
      {account.status === 'loading' && <p role="status">Checking your sign-in…</p>}
      {account.status === 'unavailable' && (
        <div className="card">
          <h2>Accounts need the RoadRelay server</h2>
          <p>
            This copy of the app is running without one, so there is nothing to sign in to. Riding,
            the hazard desk and the group relay work the same without it.
          </p>
        </div>
      )}
      {account.status !== 'loading' &&
        account.status !== 'unavailable' &&
        (account.user ? (
          <Signed
            user={account.user}
            offline={account.status === 'offline'}
            waiting={account.waiting}
          />
        ) : (
          <Gate offline={account.status === 'offline'} />
        ))}
    </section>
  )
}

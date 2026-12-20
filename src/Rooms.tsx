import { Send } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Hazard } from './engine.ts'
import {
  type Joined,
  type Message,
  type Role,
  type RoomKind,
  cleanLine,
  clock,
  inviteLink,
  inviteOf,
  inviteText,
  kindLabel,
  limits,
  loadRooms,
  merge,
  newId,
  roleLabel,
  saveName,
  saveRooms,
  savedName,
  validCode,
} from './rooms.ts'
import { sector } from './route.ts'
import { ShareButton } from './ShareButton.tsx'

type Reply = { room: { kind: RoomKind; title: string }; messages: Message[]; last: number }
type Open = { kind: RoomKind; title: string } | null

async function call(
  room: Joined | { code: string; device: string },
  body: { since: number; open: Open; send: { name: string; role: Role; text: string } | null },
): Promise<{ status: number; data?: Reply; error?: string }> {
  try {
    const res = await fetch('./api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(6500),
      body: JSON.stringify({ room: room.code, device: room.device, ...body }),
    })
    const data = await res.json()
    return res.ok ? { status: 200, data } : { status: res.status, error: data.error }
  } catch {
    return { status: 0, error: 'No connection' }
  }
}

function Seg<T extends string>({
  label,
  value,
  options,
  set,
}: {
  label: string
  value: T
  options: [T, string][]
  set: (v: T) => void
}) {
  return (
    <fieldset className="seg inline">
      <legend className="srOnly">{label}</legend>
      {options.map(([v, text]) => (
        <button type="button" key={v} aria-pressed={value === v} onClick={() => set(v)}>
          {text}
        </button>
      ))}
    </fieldset>
  )
}

function RoomView({ room, name, leave }: { room: Joined; name: string; leave: () => void }) {
  const [messages, setMessages] = useState<Message[]>([])
  const [draft, setDraft] = useState('')
  const [role, setRole] = useState<Role>('rider')
  const [problem, setProblem] = useState('')
  const [gone, setGone] = useState(false)
  const last = useRef(0)
  const end = useRef<HTMLLIElement>(null)

  const poll = useCallback(
    async (send: { name: string; role: Role; text: string } | null = null) => {
      const r = await call(room, { since: last.current, open: null, send })
      if (r.status === 404) return setGone(true)
      if (!r.data) {
        setProblem(send ? `Not sent. ${r.error ?? 'Try again.'}` : '')
        return false
      }
      setProblem('')
      last.current = Math.max(last.current, r.data.last)
      if (r.data.messages.length) setMessages((m) => merge(m, r.data?.messages ?? []))
      return true
    },
    [room],
  )
  useEffect(() => {
    last.current = 0
    setMessages([])
    setGone(false)
    void poll()
    const t = setInterval(() => {
      if (!document.hidden && navigator.onLine) void poll()
    }, 4000)
    return () => clearInterval(t)
  }, [poll])
  useEffect(() => {
    if (messages.length) end.current?.scrollIntoView({ block: 'nearest' })
  }, [messages.length])

  async function submit() {
    const text = cleanLine(draft, limits.text)
    if (!text) return
    saveName(name)
    if (await poll({ name: cleanLine(name, limits.name) || 'Rider', role, text })) setDraft('')
  }

  return (
    <section className="panel roomView" aria-label={room.title}>
      <div className="roomHead">
        <div>
          <h2>{room.title}</h2>
          <p className="chip">{kindLabel[room.kind]}</p>
        </div>
        <div className="actions">
          <ShareButton
            text={() => inviteText(room, inviteLink(room.code))}
            label="Invite someone"
          />
          <button type="button" className="btn" onClick={leave}>
            Leave
          </button>
        </div>
      </div>
      <p className="hint">
        Anyone with the invite link can read and write here. Do not share phone numbers or
        addresses.
        {room.kind === 'case' && ' Roles are what people say they are. They are not checked.'}
      </p>
      {gone ? (
        <p className="notice" role="status">
          This room has expired or does not exist. Rooms are kept for seven days after the last
          message.
        </p>
      ) : (
        <>
          <ol className="thread" aria-label="Messages" aria-live="polite">
            {messages.length === 0 && <li className="empty">No messages yet. Say hello.</li>}
            {messages.map((m) => (
              <li key={m.seq} data-mine={m.mine}>
                <span className="who">
                  {m.name}
                  {m.role !== 'rider' && <em data-role={m.role}>{roleLabel[m.role]}</em>}
                  <time>{clock(m.at)}</time>
                </span>
                <p>{m.text}</p>
              </li>
            ))}
            <li ref={end} aria-hidden="true" />
          </ol>
          {room.kind === 'case' && (
            <Seg
              label="I am writing as"
              value={role}
              options={(Object.keys(roleLabel) as Role[]).map((r) => [r, roleLabel[r]])}
              set={setRole}
            />
          )}
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault()
              void submit()
            }}
          >
            <input
              aria-label="Message"
              value={draft}
              maxLength={limits.text}
              placeholder="Write a message"
              autoComplete="off"
              onChange={(e) => setDraft(e.target.value)}
            />
            <button type="submit" className="btn dark" disabled={!draft.trim()}>
              <Send /> Send
            </button>
          </form>
          {problem && (
            <p className="problem" role="alert">
              {problem}
            </p>
          )}
        </>
      )}
    </section>
  )
}

export function Rooms({ spots }: { spots: Hazard[] }) {
  const [list, setList] = useState(loadRooms)
  const [active, setActive] = useState('')
  const [invite, setInvite] = useState(() => inviteOf(location.hash))
  const [name, setName] = useState(savedName)
  const [kind, setKind] = useState<RoomKind>('riders')
  const [title, setTitle] = useState('')
  const confirmed = spots.filter((s) => s.confirmed)
  const [spot, setSpot] = useState('')
  const [note, setNote] = useState('')

  useEffect(() => {
    const sync = () => setInvite(inviteOf(location.hash))
    addEventListener('hashchange', sync)
    return () => removeEventListener('hashchange', sync)
  }, [])
  const keep = (next: Joined[]) => {
    setList(next)
    saveRooms(next)
  }
  const open =
    list.find((r) => r.code === active) ??
    (invite ? list.find((r) => r.code === invite) : undefined)

  async function join() {
    if (!validCode(invite)) return
    const entry = { code: invite, device: newId() }
    const r = await call(entry, { since: 0, open: null, send: null })
    if (!r.data)
      return setNote(
        r.status === 404 ? 'That room does not exist or has expired.' : (r.error ?? ''),
      )
    const joined: Joined = { ...entry, kind: r.data.room.kind, title: r.data.room.title }
    keep([joined, ...list.filter((x) => x.code !== invite)])
    setNote('')
    setActive(invite)
  }

  async function create() {
    const hazard = confirmed.find((s) => s.key === spot)
    const label =
      kind === 'case' && hazard
        ? `${hazard.kind} near ${sector(hazard.m)}`
        : cleanLine(title, limits.title)
    if (!label)
      return setNote(kind === 'case' ? 'Pick a hazard or name the case.' : 'Give the room a name.')
    const entry = { code: newId(), device: newId() }
    const r = await call(entry, { since: 0, open: { kind, title: label }, send: null })
    if (!r.data) return setNote(r.error ?? 'Could not create the room.')
    keep([{ ...entry, kind, title: label }, ...list])
    setNote('')
    setTitle('')
    setActive(entry.code)
  }

  return (
    <div className="page rooms">
      <h1>Rooms</h1>
      <p className="lede">
        Talk to other riders, or bring a rider, a civic officer and a repair crew into one room
        about one hazard.
      </p>

      {invite && !list.some((r) => r.code === invite) && (
        <section className="panel" aria-label="Invitation">
          <h2>You were invited to a room</h2>
          <label className="field">
            <span>Your name in the room</span>
            <input
              value={name}
              maxLength={limits.name}
              placeholder="For example, Asha"
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <div className="actions">
            <button type="button" className="btn dark" onClick={join}>
              Join the room
            </button>
          </div>
        </section>
      )}

      {open && (
        <RoomView
          key={open.code}
          room={open}
          name={name}
          leave={() => {
            keep(list.filter((r) => r.code !== open.code))
            setActive('')
            if (invite === open.code) history.replaceState(null, '', '#rooms')
            setInvite('')
          }}
        />
      )}

      {list.length > 0 && (
        <section className="panel" aria-label="Your rooms">
          <h2>Your rooms</h2>
          <ul className="roomList">
            {list.map((r) => (
              <li key={r.code}>
                <button
                  type="button"
                  aria-current={open?.code === r.code ? 'true' : undefined}
                  onClick={() => setActive(r.code)}
                >
                  <b>{r.title}</b>
                  <span>{kindLabel[r.kind]}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel" aria-label="Start a room">
        <h2>Start a room</h2>
        <Seg
          label="Kind of room"
          value={kind}
          options={[
            ['riders', "Riders' room"],
            ['case', 'Case room'],
          ]}
          set={setKind}
        />
        {kind === 'case' ? (
          <>
            <label className="field">
              <span>Which hazard</span>
              <select value={spot} onChange={(e) => setSpot(e.target.value)}>
                <option value="">Name it myself</option>
                {confirmed.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.kind} near {sector(s.m)}
                  </option>
                ))}
              </select>
            </label>
            {!spot && (
              <label className="field">
                <span>Name of the case</span>
                <input
                  value={title}
                  maxLength={limits.title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
            )}
          </>
        ) : (
          <label className="field">
            <span>Name of the room</span>
            <input
              value={title}
              maxLength={limits.title}
              placeholder="For example, Morning ride group"
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
        )}
        <label className="field">
          <span>Your name in the room</span>
          <input value={name} maxLength={limits.name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="actions">
          <button type="button" className="btn dark" onClick={create}>
            Create room
          </button>
        </div>
        {note && (
          <p className="problem" role="alert">
            {note}
          </p>
        )}
        <p className="hint">
          You get an invite link to send. Rooms are kept for seven days after the last message. They
          are not encrypted, so keep private details out.
        </p>
      </section>
    </div>
  )
}

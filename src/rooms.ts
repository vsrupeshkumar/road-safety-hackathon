// Rooms: riders talking to riders, and a case room where a rider, a civic officer and a repair
// crew talk about one hazard. The code in the invite link is the only key. Roles are what a
// person says they are. Nothing here checks who they really are.
export type RoomKind = 'riders' | 'case'
export type Role = 'rider' | 'officer' | 'repair'
export type Joined = { code: string; device: string; kind: RoomKind; title: string }
export type Message = {
  seq: number
  name: string
  role: Role
  text: string
  at: number
  mine: boolean
}

export const roleLabel: Record<Role, string> = {
  rider: 'Rider',
  officer: 'Civic officer',
  repair: 'Repair crew',
}
export const kindLabel: Record<RoomKind, string> = {
  riders: "Riders' room",
  case: 'Case room',
}
export const limits = { text: 280, name: 20, title: 60 }

const listKey = 'roadrelay:rooms:1'
const nameKey = 'roadrelay:name:1'
export const newId = () => crypto.randomUUID().replaceAll('-', '')
export const validCode = (v: unknown): v is string =>
  typeof v === 'string' && /^[a-f0-9]{32}$/.test(v)

export function loadRooms(): Joined[] {
  try {
    const raw = JSON.parse(localStorage.getItem(listKey) ?? '[]')
    if (!Array.isArray(raw)) return []
    return raw
      .filter(
        (r) =>
          validCode(r?.code) &&
          validCode(r.device) &&
          (r.kind === 'riders' || r.kind === 'case') &&
          typeof r.title === 'string',
      )
      .slice(0, 20)
  } catch {
    return []
  }
}
export function saveRooms(list: Joined[]) {
  try {
    localStorage.setItem(listKey, JSON.stringify(list.slice(0, 20)))
  } catch {
    // Private mode: rooms work for this visit and are forgotten after.
  }
}
export function savedName() {
  try {
    return localStorage.getItem(nameKey) ?? ''
  } catch {
    return ''
  }
}
export function saveName(name: string) {
  try {
    localStorage.setItem(nameKey, name)
  } catch {
    // Not remembered. The rider can type it again.
  }
}

export const inviteLink = (code: string, base = location.href.split('#')[0]) =>
  `${base}#rooms=${code}`
export function inviteOf(hash: string) {
  const code = hash.startsWith('#rooms=') ? hash.slice(7) : ''
  return validCode(code) ? code : ''
}

export function inviteText(room: Joined, link: string) {
  return room.kind === 'case'
    ? `Join the RoadRelay case room "${room.title}". Riders, a civic officer and a repair crew can all write here: ${link}`
    : `Join my RoadRelay riders' room "${room.title}": ${link}`
}

export const clock = (at: number) =>
  new Date(at).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Kolkata',
  })

export function cleanLine(v: string, max: number) {
  return v.replace(/\s+/g, ' ').trim().slice(0, max)
}

// Merge new messages into the list by their order number, so a repeated poll never doubles one.
export function merge(old: Message[], more: Message[]) {
  const seen = new Set(old.map((m) => m.seq))
  return [...old, ...more.filter((m) => !seen.has(m.seq))].sort((a, b) => a.seq - b.seq).slice(-400)
}

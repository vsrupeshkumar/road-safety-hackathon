// Notice reader: read a traffic notice written in plain English and pull out what a rider
// needs: what is closed or unsafe, from when to when, and which hours of the day. The rules are
// deliberately simple and the app shows what it understood, so a wrong reading is easy to see.
// It never invents a date. If it cannot find one, it will not warn from the notice.

const months = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
]
const ist = 19800000

export type Hazard =
  | 'night_work'
  | 'underpass_closed'
  | 'crossing_closed'
  | 'waterlogging'
  | 'unlit'
  | 'road_closed'
  | 'other'

export const hazardLabel: Record<Hazard, string> = {
  night_work: 'Night work zone',
  underpass_closed: 'Underpass closed',
  crossing_closed: 'Level crossing closed',
  waterlogging: 'Waterlogging',
  unlit: 'Unlit stretch',
  road_closed: 'Road closed',
  other: 'Road notice',
}

export type Parsed = {
  hazard: Hazard
  severity: 'High' | 'Medium'
  start?: number
  end?: number // inclusive, end of that day in IST
  hours?: { from: number; to: number } // minutes after midnight IST, may wrap past midnight
  places: string[]
  alternative: boolean
  confidence: 'high' | 'medium' | 'low'
  notes: string[]
}

function dayStart(y: number, m: number, d: number) {
  return Date.UTC(y, m, d) - ist
}

function dates(text: string, now: number) {
  const year = new Date(now + ist).getUTCFullYear()
  const found: { at: number; index: number; assumedYear: boolean }[] = []
  const re = new RegExp(
    `\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${months.map((m) => m.slice(0, 3)).join('|')})[a-z]*\\.?(?:,?\\s+(\\d{4}))?`,
    'gi',
  )
  for (const m of text.matchAll(re)) {
    const d = Number(m[1])
    const mo = months.findIndex((x) => x.startsWith(m[2].toLowerCase()))
    if (d < 1 || d > 31 || mo < 0) continue
    found.push({
      at: dayStart(m[3] ? Number(m[3]) : year, mo, d),
      index: m.index ?? 0,
      assumedYear: !m[3],
    })
  }
  return found
}

function clock(h: string, mi: string | undefined, ap: string | undefined) {
  let hour = Number(h)
  if (ap) {
    const a = ap.toLowerCase()
    if (a === 'pm' && hour < 12) hour += 12
    if (a === 'am' && hour === 12) hour = 0
  }
  if (hour > 24) return
  return hour * 60 + Number(mi ?? 0)
}

function hoursOf(text: string) {
  const re =
    /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:to|-|–|till|until)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/gi
  for (const m of text.matchAll(re)) {
    // Needs a clock sign, so "7 to 21 December" is not read as hours.
    if (!(m[2] || m[3] || m[5] || m[6])) continue
    const from = clock(m[1], m[2], m[3] ?? m[6])
    const to = clock(m[4], m[5], m[6] ?? m[3])
    if (from === undefined || to === undefined || from === to) continue
    return { from, to: to % 1440 }
  }
  const mid = /\bmidnight\s*(?:to|-|–|till|until)\s*(\d{1,2})(?::(\d{2}))?\s*(am)?/i.exec(text)
  if (mid) {
    const to = clock(mid[1], mid[2], 'am')
    if (to !== undefined) return { from: 0, to }
  }
}

function placesOf(text: string) {
  const out: string[] = []
  const re =
    /\b(?:at|near|on|from|to|via|towards|between|and)\s+((?:[A-Z][\w.'’-]*)(?:\s+(?:of|de)?\s*[A-Z][\w.'’-]*){0,4})/g
  const skip = new Set([
    'The',
    'This',
    'All',
    'Traffic',
    'Police',
    'Road',
    'Date',
    'From',
    'On',
    'Between',
  ])
  for (const m of text.matchAll(re)) {
    const p = m[1].replace(/\s+/g, ' ').trim()
    if (skip.has(p) || months.some((x) => p.toLowerCase().startsWith(x.slice(0, 3)))) continue
    if (!out.includes(p)) out.push(p)
  }
  return out.slice(0, 6)
}

export function parse(text: string, now: number): Parsed {
  const t = text.replace(/\s+/g, ' ').trim()
  const lower = t.toLowerCase()
  const notes: string[] = []
  const closed = /\b(clos(?:ed|ure)|blocked|shut|not (?:be )?(?:open|available|allowed))\b/.test(
    lower,
  )
  let hazard: Hazard = 'other'
  if (/\bunderpass\b|\bsubway\b/.test(lower) && closed) hazard = 'underpass_closed'
  else if (/\blevel crossing\b|\brailway crossing\b|\bLC[- ]?\d+/i.test(t) && closed)
    hazard = 'crossing_closed'
  else if (/\bwaterlog|\bflooded?\b|\bwater logging\b/.test(lower)) hazard = 'waterlogging'
  else if (/\bunlit\b|\bno street ?lights?\b|\bdark stretch\b/.test(lower)) hazard = 'unlit'
  else if (
    /\bnight\b|\bmidnight\b|\bwork\b/.test(lower) &&
    /\b(work|diversion|divert)\b/.test(lower)
  )
    hazard = 'night_work'
  else if (closed) hazard = 'road_closed'

  const alternative = /\b(divert|diversion|alternat(?:e|ive)|use .* instead|via)\b/.test(lower)
  const ds = dates(t, now)
  let start: number | undefined
  let end: number | undefined
  const until = /\b(till|until|upto|up to|through|ending|ends?)\b[^.]{0,12}?$/i
  for (const d of ds) {
    const before = t.slice(Math.max(0, d.index - 18), d.index)
    if (until.test(before) && end === undefined) end = d.at
    else if (start === undefined) start = d.at
    else if (end === undefined && d.at >= start) end = d.at
  }
  // "from 7 to 21 December" gives 7 with no month. Pair a bare day with the next month name.
  const span =
    /\b(\d{1,2})(?:st|nd|rd|th)?\s*(?:to|-|–|till|until)\s*(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)(?:,?\s+(\d{4}))?/i.exec(
      t,
    )
  if (span && start === undefined) {
    const mo = months.findIndex((x) => x.startsWith(span[3].slice(0, 3).toLowerCase()))
    if (mo >= 0) {
      const y = span[4] ? Number(span[4]) : new Date(now + ist).getUTCFullYear()
      start = dayStart(y, mo, Number(span[1]))
      end = dayStart(y, mo, Number(span[2]))
    }
  }
  if (ds.some((d) => d.assumedYear) || (span && !span[4]))
    notes.push('No year in the notice, so this year was assumed.')
  const hours = hoursOf(t)
  if (hours === undefined && /\bnight\b/.test(lower) && hazard === 'night_work')
    notes.push('It says night but gives no hours. Check them before you ride.')
  const endStated = end !== undefined
  if (start !== undefined && end === undefined) {
    end = start + 30 * 86400000
    notes.push('No end date found. This will stop warning 30 days after the start.')
  }
  if (end !== undefined) end = end + 86400000 - 1
  if (start !== undefined && end !== undefined && end < start) {
    notes.push('The end date is before the start. Check the notice.')
    end = undefined
  }
  const places = placesOf(t)
  const confidence =
    start !== undefined && endStated && end !== undefined && hazard !== 'other'
      ? 'high'
      : start !== undefined && hazard !== 'other'
        ? 'medium'
        : 'low'
  const severity =
    hazard === 'night_work' ||
    hazard === 'waterlogging' ||
    hazard === 'unlit' ||
    ((hazard === 'underpass_closed' || hazard === 'crossing_closed' || hazard === 'road_closed') &&
      !alternative)
      ? 'High'
      : 'Medium'
  if (
    (hazard === 'underpass_closed' || hazard === 'crossing_closed' || hazard === 'road_closed') &&
    !alternative
  )
    notes.push(
      'No other route is named, so there may be nowhere safe to go. Plan before you leave.',
    )
  return { hazard, severity, start, end, hours, places, alternative, confidence, notes }
}

export type State =
  | { kind: 'upcoming'; at: number }
  | { kind: 'active'; until: number; today?: number }
  | { kind: 'paused'; at: number }
  | { kind: 'ended'; at: number }
  | { kind: 'unknown' }

function minutesIST(ms: number) {
  const d = new Date(ms + ist)
  return d.getUTCHours() * 60 + d.getUTCMinutes()
}

// Is the hazard live at this moment? Daily hours may wrap past midnight (22:00 to 05:00).
export function stateAt(p: Parsed, now: number): State {
  if (p.confidence === 'low' || p.start === undefined || p.end === undefined)
    return { kind: 'unknown' }
  if (now < p.start) return { kind: 'upcoming', at: p.start }
  if (now > p.end) return { kind: 'ended', at: p.end }
  if (!p.hours) return { kind: 'active', until: p.end }
  const { from, to } = p.hours
  const m = minutesIST(now)
  const wraps = to <= from
  const inside = wraps ? m >= from || m < to : m >= from && m < to
  const midnight = Math.floor((now + ist) / 86400000) * 86400000 - ist
  if (inside) {
    const endToday = midnight + (wraps && m >= from ? 86400000 : 0) + to * 60000
    return { kind: 'active', until: Math.min(endToday, p.end), today: endToday }
  }
  const nextOpen = midnight + from * 60000 + (m >= from ? 86400000 : 0)
  return nextOpen > p.end ? { kind: 'ended', at: p.end } : { kind: 'paused', at: nextOpen }
}

export function span(ms: number) {
  const mins = Math.max(0, Math.round(ms / 60000))
  const d = Math.floor(mins / 1440)
  const h = Math.floor((mins % 1440) / 60)
  const m = mins % 60
  if (d) return `${d} d ${h} h`
  if (h) return `${h} h ${m} min`
  return `${m} min`
}

export function clockText(min: number) {
  const h = Math.floor(min / 60) % 24
  const m = min % 60
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`
}

export function dayText(ms: number) {
  return new Date(ms).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  })
}

export function describe(p: Parsed, now: number) {
  const s = stateAt(p, now)
  if (s.kind === 'unknown') return 'Dates not clear. Not used for warnings.'
  if (s.kind === 'upcoming') return `Starts in ${span(s.at - now)}`
  if (s.kind === 'ended') return 'Ended'
  if (s.kind === 'paused') return `Not in force now. Next starts in ${span(s.at - now)}`
  return `In force. Ends in ${span(s.until - now)}`
}

export function noticeShare(p: Parsed, now: number) {
  const win =
    p.start !== undefined && p.end !== undefined
      ? `${dayText(p.start)} to ${dayText(p.end)}`
      : 'dates unclear'
  const hrs = p.hours ? `, ${clockText(p.hours.from)} to ${clockText(p.hours.to)}` : ''
  const where = p.places.length ? ` Places: ${p.places.slice(0, 3).join(', ')}.` : ''
  return `Road notice: ${hazardLabel[p.hazard]} (${p.severity}). ${win}${hrs}.${where} ${describe(p, now)}. Check the original notice before you ride. Read with RoadRelay.`
}

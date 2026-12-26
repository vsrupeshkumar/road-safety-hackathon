// When to speak on Live GPS, and what to say. Pure: the same inputs give the same words.
// Two kinds of message: a confirmed hazard ahead, and "I cannot warn you now".
// The second matters because a rider cannot tell a quiet road from a broken phone.
import type { Kind } from './engine.ts'
import type { Direction } from './approach.ts'
import { callPoints, dueCall } from './copilot.ts'
import { type Language, riderText } from './preferences.ts'

export type Message =
  | { kind: 'hazard'; hazard: Kind; metres: number; last: boolean }
  | { kind: 'gps-lost' | 'gps-back' | 'left-road' | 'reports-old' }

export type Input = {
  now: number
  /** The newest usable fix on the pilot road, or null. */
  fixAt: number | null
  /** A good fix that is not on the pilot road. Never true together with a fresh fixAt. */
  offRoad: boolean
  dir: Direction
  /** Speed from the receiver in m/s, or null when it gives none. */
  speed: number | null
  m: number
  ahead?: { key: string; m: number; kind: Kind }
  /** Time since the group last answered. null when there is no group or no answer yet. */
  reportsAge: number | null
}
type Told = { key: string; kind: Kind; m: number; dir: Direction; at: number }
export type VoiceMemory = {
  points: ReadonlySet<string>
  told: readonly Told[]
  /** What the rider was last led to believe about cover. */
  cover: 'none' | 'on' | 'lost' | 'away'
  /** Last moment with a good fix on the road, and last moment the rider clearly moved. */
  goodAt: number
  movedAt: number
  /** First of an unbroken run of good fixes, so one lucky fix does not say "GPS is back". */
  goodSince: number | null
  oldSaid: boolean
}
export const voiceSettings = {
  /** A fix older than this is too old to say a distance from. */
  speakWithinMs: 3000,
  /** Quiet this long after the last good fix, while moving, is announced. */
  lostAfterMs: 8000,
  /** Moving this recently still counts. Weak GPS can hide the direction for a while. */
  movedWithinMs: 12000,
  /** Good fixes for this long before cover is announced as back. */
  backAfterMs: 2000,
  reportsOldMs: 15 * 60000,
  /** After a late start, 250 m and then 200 m would follow at once. Skip the repeat. */
  repeatMs: 6000,
  /** The same kind of hazard this close is one hazard on a segment edge. */
  sameHazardM: 75,
  /** Forget a hazard this far away, so the next lap is warned again. */
  forgetM: 600,
}
export const silent: VoiceMemory = {
  points: new Set(),
  told: [],
  cover: 'none',
  goodAt: -Infinity,
  movedAt: -Infinity,
  goodSince: null,
  oldSaid: false,
}

const S = voiceSettings
export function listen(memory: VoiceMemory, x: Input): { memory: VoiceMemory; say?: Message } {
  const age = x.fixAt === null ? Infinity : x.now - x.fixAt
  const good = age <= S.speakWithinMs && age >= -3000
  let next = memory
  let say: Message | undefined
  if (good) {
    const goodSince = memory.goodSince ?? x.now
    next = { ...memory, goodAt: x.fixAt ?? x.now, goodSince }
    if (x.speed !== null) next.movedAt = x.speed > 1.5 ? x.now : -Infinity
    else if (x.dir) next.movedAt = x.now
    if (memory.cover === 'none') next.cover = 'on'
    else if (memory.cover !== 'on' && x.now - goodSince >= S.backAfterMs) {
      next.cover = 'on'
      say = { kind: 'gps-back' }
    }
  } else {
    next = { ...memory, goodSince: null }
    // A parked phone may stop sending fixes. Only a rider who was moving needs telling.
    const moving = memory.goodAt - memory.movedAt <= S.movedWithinMs
    if (memory.cover === 'on' && moving && x.now - memory.goodAt >= S.lostAfterMs) {
      next.cover = x.offRoad ? 'away' : 'lost'
      say = { kind: x.offRoad ? 'left-road' : 'gps-lost' }
    }
  }
  if (x.reportsAge !== null && x.reportsAge >= S.reportsOldMs) {
    if (!next.oldSaid && !say && good) {
      next = { ...next, oldSaid: true }
      say = { kind: 'reports-old' }
    }
  } else if (next.oldSaid) next = { ...next, oldSaid: false }
  if (!good) return { memory: next, say }

  const told = next.told.filter((t) => Math.abs(t.m - x.m) <= S.forgetM)
  if (told.length !== next.told.length) {
    const keep = told.map((t) => `${t.key}@`)
    next = {
      ...next,
      told,
      points: new Set([...next.points].filter((p) => keep.some((k) => p.startsWith(k)))),
    }
  }
  const spot = x.ahead
  if (!spot || !x.dir) return { memory: next, say }
  const gap = Math.abs(spot.m - x.m)
  const known = told.find(
    (t) => t.kind === spot.kind && t.dir === x.dir && Math.abs(t.m - spot.m) <= S.sameHazardM,
  )
  const key = known?.key ?? `${spot.key}:${x.dir}`
  const point = dueCall(next.points, key, gap)
  if (point === null) return { memory: next, say }
  const points = new Set(next.points)
  for (const p of callPoints) if (p >= point) points.add(`${key}@${p}`)
  const last = point === callPoints[callPoints.length - 1]
  if (known && !last && x.now - known.at < S.repeatMs)
    return { memory: { ...next, points }, say }
  const mine = { key, kind: spot.kind, m: known?.m ?? spot.m, dir: x.dir, at: x.now }
  return {
    memory: { ...next, points, told: [...told.filter((t) => t !== known), mine] },
    // A hazard always beats a message about cover.
    say: {
      kind: 'hazard',
      hazard: spot.kind,
      // The pin is a 50 m segment and the fix has an error. Do not sound more exact than that.
      metres: Math.max(50, Math.round(gap / 50) * 50),
      last,
    },
  }
}

type Fixed = Exclude<Message['kind'], 'hazard'> | 'on'
const lines: Record<Language, { about: (hazard: string, m: number) => string } & Record<Fixed, string>> = {
  en: {
    about: (h, m) => `${h}, about ${m} metres.`,
    on: 'Voice warnings are on.',
    'gps-lost': 'GPS lost. No warnings until it returns.',
    'gps-back': 'GPS is back. Warnings are on.',
    'left-road': 'You have left the pilot road. No warnings here.',
    'reports-old': 'No contact with the group for 15 minutes. Warnings may be missing.',
  },
  hi: {
    about: (h, m) => `${h}, लगभग ${m} मीटर।`,
    on: 'आवाज़ की चेतावनी चालू है।',
    'gps-lost': 'जीपीएस नहीं मिल रहा। लौटने तक चेतावनी नहीं मिलेगी।',
    'gps-back': 'जीपीएस लौट आया। चेतावनी चालू है।',
    'left-road': 'आप पायलट सड़क से बाहर हैं। यहाँ चेतावनी नहीं मिलेगी।',
    'reports-old': '15 मिनट से समूह से संपर्क नहीं है। कुछ चेतावनी छूट सकती है।',
  },
  or: {
    about: (h, m) => `${h}, ପ୍ରାୟ ${m} ମିଟର।`,
    on: 'ସ୍ୱର ଚେତାବନୀ ଚାଲୁ ଅଛି।',
    'gps-lost': 'ଜିପିଏସ୍ ମିଳୁନାହିଁ। ଫେରିବା ପର୍ଯ୍ୟନ୍ତ ଚେତାବନୀ ମିଳିବ ନାହିଁ।',
    'gps-back': 'ଜିପିଏସ୍ ଫେରିଲା। ଚେତାବନୀ ଚାଲୁ ଅଛି।',
    'left-road': 'ଆପଣ ପାଇଲଟ୍ ରାସ୍ତା ବାହାରେ ଅଛନ୍ତି। ଏଠାରେ ଚେତାବନୀ ମିଳିବ ନାହିଁ।',
    'reports-old': '15 ମିନିଟ୍ ହେଲା ଗୋଷ୍ଠୀ ସହ ଯୋଗାଯୋଗ ନାହିଁ। କିଛି ଚେତାବନୀ ଛାଡ଼ି ଯାଇପାରେ।',
  },
  ta: {
    about: (h, m) => `${h}, சுமார் ${m} மீட்டர்.`,
    on: 'குரல் எச்சரிக்கை இயங்குகிறது.',
    'gps-lost': 'ஜிபிஎஸ் கிடைக்கவில்லை. அது திரும்பும் வரை எச்சரிக்கை வராது.',
    'gps-back': 'ஜிபிஎஸ் திரும்பியது. எச்சரிக்கை இயங்குகிறது.',
    'left-road': 'நீங்கள் சோதனைச் சாலைக்கு வெளியே உள்ளீர்கள். இங்கே எச்சரிக்கை வராது.',
    'reports-old': '15 நிமிடங்களாகக் குழுவுடன் தொடர்பு இல்லை. சில எச்சரிக்கைகள் வராமல் போகலாம்.',
  },
}
export function words(message: Message | 'on', lang: Language) {
  const t = lines[lang]
  if (message === 'on') return t.on
  if (message.kind !== 'hazard') return t[message.kind]
  const line = t.about(riderText[lang][message.hazard], message.metres)
  return message.last ? `${line} ${riderText[lang].slow}${lang === 'hi' || lang === 'or' ? '।' : '.'}` : line
}

// The test ride: the real Live GPS code, fed made-up positions and one made-up report.
export const testRide = {
  fromM: 2380,
  metresPerSecond: 11,
  hazard: { m: 2825, key: 'test-ride', kind: 'Pothole' as Kind, count: 3 },
  /** Seconds without any position, after the hazard is passed. */
  outage: [48, 60] as const,
  seconds: 68,
}
/** Position on the road at a second of the test ride, or null while its GPS is cut. */
export function testRideAt(second: number) {
  const [from, to] = testRide.outage
  if (second >= from && second < to) return null
  return testRide.fromM + second * testRide.metresPerSecond
}

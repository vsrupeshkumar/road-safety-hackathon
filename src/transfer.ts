import { kinds, type Kind } from './engine.ts'
import { lengthM } from './route.ts'
export type Vote = { segment: number; kind: Kind; at: number; source?: string }
export const voteLifetime = 15 * 60 * 1000
export const voteSkew = 30000
export const validId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{32}$/.test(value)
export function voteFresh(at: number, now: number) {
  return Number.isSafeInteger(at) && at > 0 && at > now - voteLifetime && at <= now + voteSkew
}
export function validSpot(value: unknown): value is Pick<Vote, 'segment' | 'kind'> {
  if (!value || typeof value !== 'object' || !('segment' in value) || !('kind' in value))
    return false
  const { segment, kind } = value
  return (
    typeof segment === 'number' &&
    Number.isSafeInteger(segment) &&
    segment >= 0 &&
    segment * 50 < lengthM &&
    kinds.includes(kind as Kind)
  )
}
export function validVote(value: unknown, now: number): value is Vote {
  return (
    validSpot(value) &&
    'at' in value &&
    typeof value.at === 'number' &&
    voteFresh(value.at, now) &&
    (!('source' in value) || validId(value.source))
  )
}
const encode = (s: string) => new TextEncoder().encode(s)
const hex = (b: ArrayBuffer) =>
  Array.from(new Uint8Array(b), (v) => v.toString(16).padStart(2, '0')).join('')
// Keep one pseudonym per browser profile per group, even on rejoining.
export async function profile(room: string, seed: string) {
  return hex(await crypto.subtle.digest('SHA-256', encode(room + seed))).slice(0, 32)
}
async function tag(room: string, message: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    encode(room),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return hex(await crypto.subtle.sign('HMAC', key, encode(message))).slice(0, 32)
}
// Plain ASCII fits a single GSM-7 SMS. No link, GPS fix or invite is included.
export async function packVote(room: string, device: string, vote: Vote) {
  const payload = ['RR1 NH16', vote.kind, vote.segment, vote.at, vote.source ?? device].join('/')
  return `${payload}/${await tag(room, payload)}`
}
export async function readVote(room: string, text: string, now: number): Promise<Vote | null> {
  if (text.length > 160) return null
  const parts = text.trim().split('/')
  if (parts.length !== 6 || parts[0] !== 'RR1 NH16') return null
  const [, kind, index, time, source, mac] = parts
  const segment = Number(index),
    at = Number(time)
  const vote = { kind, segment, at, source }
  if (!validVote(vote, now) || mac !== (await tag(room, parts.slice(0, 5).join('/')))) return null
  return vote
}

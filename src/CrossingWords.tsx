// Words, numbers and small helpers shared by the parts of Crossing Check. Nothing here
// decides anything: every sentence is chosen from the output of the real replay.
import { useLayoutEffect, useRef, useState } from 'react'
import { reasonText, type SiteReason, type SiteReview } from './crossing.ts'
import type { Refusal } from './crossingPack.ts'
import type { CrossingCase, Frame, Replay } from './evaluate/crossing.ts'
import { liveSettings } from './settings.ts'

export const quorum = liveSettings.quorum
/** Exact scenario time: three decimals, nothing hidden by rounding. */
export const exact = (ms: number) => `${(ms / 1000).toFixed(3)} s`
/** Scenario time for reading at a glance. */
export const secs = (ms: number) => `${Number((ms / 1000).toFixed(1))} s`
export const whole = (n: number) => n.toLocaleString('en-GB')
export const metres = (from: number, to: number) => `${whole(from)}–${whole(to)} m`
export const towards = (direction: 1 | -1) =>
  direction === 1 ? 'Baramunda toward Vani Vihar' : 'Vani Vihar toward Baramunda'
export const reasonNames: Record<SiteReview['reason'], string> = {
  'obstructed-view': 'View is blocked',
  'limited-sight-distance': 'Short sight distance',
}
export const dateTime = (ms: number) =>
  `${new Date(ms).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  })} IST`
export const profiles = (n: number) => `${n} of ${quorum} profiles`

export const frameAt = (frames: Frame[], t: number) => {
  let found = frames[0]
  for (const f of frames) {
    if (f.atMs > t) break
    found = f
  }
  return found
}
/** The last decision the phone makes before braking has to start. */
export const lastChance = (r: Replay) => frameAt(r.frames, r.any.brakeAtMs ?? r.any.arriveAtMs ?? Infinity)

export type Answer = { tone: 'warned' | 'silent'; head: string; reason: string; count: number }
export function answerFor(r: Replay, alone: Replay): Answer {
  const f = lastChance(r)
  const count = f.communityCount
  const { site, community } = f.decision
  const { marginMs, firstAheadMs, outcome } = r.any
  if (marginMs !== null && firstAheadMs !== null && outcome !== 'missed') {
    const review = frameAt(r.frames, firstAheadMs).decision.advisories.some((a) => a.evidence.includes('reviewed-site'))
    const group = alone.community
    return {
      tone: outcome === 'timely' ? 'warned' : 'silent', count,
      head: outcome === 'timely' ? `Advisory ready ${secs(marginMs)} before braking has to start` : `Advisory came ${secs(-marginMs)} too late`,
      reason: !review
        ? 'It came from the group, because three riders agree.'
        : `It came from the site review saved on this phone. ${group.outcome === 'timely' && group.marginMs !== null ? `Riders’ reports alone would give ${secs(group.marginMs)}.` : 'Riders’ reports alone would give nothing.'}`,
    }
  }
  if (community.reason !== 'no-confirmed-group')
    return {
      tone: 'silent', count, head: 'No directional warning in time',
      reason: community.reason === 'gps-unusable'
        ? 'Three riders agree, but the GPS position is stale, so “ahead” cannot be claimed.'
        : 'Three riders agree, but the phone could not place the crossing ahead in time.',
    }
  return {
    tone: 'silent', count, head: 'No confirmed community warning',
    reason: site.reason === 'no-site' ? 'The group stays silent until three different riders agree.' : reasonText[site.reason],
  }
}

/** Short state of the site record, from what the handset itself holds. */
export const recordWords: Record<SiteReason, string> = {
  'site-ahead': 'valid, crossing ahead',
  'site-close': 'crossing very near',
  'direction-uncertain': 'direction uncertain',
  'no-site': 'none on this phone',
  'beyond-horizon': 'more than 500 m away',
  'opposite-direction': 'for the other direction',
  passed: 'crossing is behind',
  'review-draft': 'draft only, warns no one',
  'review-expired': 'Review expired',
  'review-withdrawn': 'withdrawn here',
  'review-future': 'not started yet',
  'review-invalid': 'not usable',
  'gps-missing': 'waiting for GPS',
  'gps-stale': 'paused, GPS is stale',
  'gps-coarse': 'paused, GPS is too rough',
  'road-ambiguous': 'paused, road unclear',
  'off-road': 'paused, off the mapped road',
  'wrong-corridor': 'for another road',
  'clock-rollback': 'paused, clock went back',
}

export type Moment = { at: number; who: 'Phone' | 'Reviewer'; text: string }
/** Everything worth stopping at, in order, for one approach. */
export function momentsOf(c: CrossingCase, r: Replay): Moment[] {
  const out: Moment[] = []
  const first = r.frames[0]
  const add = (at: number, who: Moment['who'], text: string) => out.push({ at, who, text })
  add(first.atMs, 'Phone', `Approach begins. This phone holds ${profiles(first.communityCount)}.`)
  const cut = c.inputs.recipientOfflineFromMs
  if (cut !== null)
    add(cut, 'Phone', `Data lost. It keeps its last update, from ${secs(frameAt(r.frames, cut).snapshotPollMs ?? cut)}.`)
  let site = ''
  let count = first.communityCount
  let key = ''
  for (const f of r.frames) {
    const { decision, atMs } = f
    if (f.communityCount !== count) {
      count = f.communityCount
      add(atMs, 'Phone', `This phone now holds ${profiles(count)}.`)
    }
    const now = decision.advisories.map((a) => `“${a.text}” Source: ${a.source}.`).join(' ')
    if (now !== key) {
      if (now) add(atMs, 'Phone', `Advisory: ${now}`)
      else {
        const close = decision.site.state === 'nearby' || decision.community.state === 'nearby'
        add(atMs, 'Phone', close ? 'Advisory ends. The crossing is too close to call “ahead” with this GPS accuracy.' : 'Advisory ends.')
      }
      key = now
    }
    if (decision.site.reason !== site) {
      site = decision.site.reason
      if (!['no-site', 'beyond-horizon', 'site-ahead', 'site-close'].includes(site)) add(atMs, 'Phone', `Site review: ${reasonText[decision.site.reason]}`)
    }
  }
  if (r.any.brakeAtMs !== null) add(r.any.brakeAtMs, 'Reviewer', 'Modelled braking has to start.')
  if (r.any.arriveAtMs !== null) add(r.any.arriveAtMs, 'Reviewer', 'The rider reaches the crossing.')
  const end = viewEnd(r)
  return out.filter((m) => m.at <= end).sort((a, b) => a.at - b.at)
}
export const viewEnd = (r: Replay) =>
  Math.min((r.any.arriveAtMs ?? Infinity) + 9000, (r.frames.at(-1) as Frame).atMs)

export const refusalWords: Record<Refusal | 'storage-unavailable' | 'storage-corrupt' | 'write-failed', string> = {
  'too-large': 'This file is too large.',
  'not-json': 'This is not a readable pack file.',
  'bad-pack': 'This is not a RoadRelay rehearsal pack.',
  checksum: 'The file is damaged or was edited. Its checksum does not match.',
  'wrong-corridor': 'This pack is for another road.',
  'wrong-geometry': 'This pack was made for another version of the road map.',
  'empty-pack': 'This pack holds no reviews.',
  'too-many-sites': 'This pack holds too many reviews.',
  'duplicate-site': 'This pack lists the same site twice.',
  'invalid-review': 'A review in it did not pass the checks.',
  'draft-in-pack': 'It contains a draft. Drafts cannot be installed from a file.',
  'future-review': 'The review date is later than the rehearsal clock.',
  'stale-revision': 'This phone already has a newer revision. An old pack cannot replace it.',
  'people-disagree': 'The people who looked do not agree yet. Only what two people agree on can be installed.',
  'enough-looks': 'No further answer is needed for this draft.',
  'invalid-look': 'This answer did not pass the checks.',
  'withdrawn-here': 'This record was withdrawn on this phone. A file cannot bring it back. Review the crossing again here, or give the new record a new id.',
  'conflicting-revision': 'It has the same revision number as this phone but different contents.',
  'not-installed': 'There is nothing saved to use. Save a draft first.',
  'already-withdrawn': 'It is already withdrawn on this phone.',
  'expired-review': 'The expiry date has passed on the rehearsal clock. Choose later dates and save a new draft.',
  'revision-exhausted': 'No more revisions are possible for this site.',
  'bad-clock': 'The rehearsal clock is not usable.',
  'storage-unavailable': 'This browser blocks storage, so nothing can be saved here.',
  'storage-corrupt': 'The saved records are damaged, so an earlier withdrawal may be missing. Reset the rehearsal to start again.',
  'write-failed': 'The browser could not save. The earlier version is still in place.',
}

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Real pixel width of a chart, so its text never scales with the screen. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(640)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setWidth(Math.max(200, Math.floor(el.clientWidth)))
    update()
    const watch = new ResizeObserver(update)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  return [ref, width] as const
}

/** A whole number typed by the reviewer, or null while it is not one within the limits. */
export const wholeNumber = (text: string, max: number) =>
  /^\d{1,7}$/.test(text.trim()) && Number(text) <= max ? Number(text) : null

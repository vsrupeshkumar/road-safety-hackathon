import { Download, Volume2, VolumeX } from 'lucide-react'
import { ShareButton } from './ShareButton.tsx'
import { useEffect, useRef, useState } from 'react'
import { save as saveEntry, useAccount } from './account.ts'
import { digest, dueCall, evidencePack, tripScore, voiceLine } from './copilot.ts'
import { forecast, type Hazard, type Ride } from './engine.ts'
import { evidenceEntry, evidenceText, tripEntry } from './history.ts'
import type { Language } from './preferences.ts'

const voiceTag = { en: 'en-IN', hi: 'hi-IN', or: 'or-IN' } as const
export const canSpeak = () => typeof speechSynthesis !== 'undefined'

export function say(text: string, lang: Language) {
  if (!canSpeak()) return false
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = voiceTag[lang]
  speechSynthesis.speak(u)
  return true
}

// Speaks one call per hazard at 400, 200 and 100 m while the replay moves. Hands-free warnings.
export function useVoice(r: Ride, now: number, lang: Language, on: boolean) {
  const [last, setLast] = useState('')
  const spoken = useRef(new Set<string>())
  const { ahead } = forecast(r, now)
  const next = ahead[0]
  useEffect(() => {
    if (!on || !next || !r.playing) return
    const key = `${next.key}`
    const point = dueCall(spoken.current, key, next.m - r.m)
    if (point === null) return
    for (const p of [400, 200, 100]) if (p >= point) spoken.current.add(`${key}@${p}`)
    const line = voiceLine(r, next, lang)
    if (line) {
      setLast(line)
      say(line, lang)
    }
  }, [on, next, r, lang])
  useEffect(() => {
    if (!r.playing && r.m <= 0) spoken.current.clear()
  }, [r.playing, r.m])
  return last
}

export function CoPilot({
  r,
  spots,
  now,
  lang,
  voice,
  setVoice,
  last,
}: {
  r: Ride
  spots: Hazard[]
  now: number
  lang: Language
  voice: boolean
  setVoice: (on: boolean) => void
  last: string
}) {
  const { score, items } = tripScore(r.logs)
  const [pack, setPack] = useState<{ text: string; hash: string } | null>(null)
  const [note, setNote] = useState('')
  const { ahead } = forecast(r, now)
  const sample = voiceLine(r, ahead[0], lang)
  const account = useAccount()
  const [tripNote, setTripNote] = useState('')
  const [packNote, setPackNote] = useState('')
  async function keep(entry: ReturnType<typeof tripEntry>, say: (text: string) => void) {
    const result = await saveEntry(entry)
    say(
      result === 'saved'
        ? 'Saved to your history.'
        : result === 'waiting'
          ? 'Offline. It will upload when you reconnect.'
          : result === 'guest'
            ? 'Sign in on the Account page to keep it.'
            : 'The server refused this entry.',
    )
  }
  async function build() {
    const text = JSON.stringify(evidencePack(r, spots, now, lang), null, 2)
    setPack({ text, hash: await digest(text) })
  }
  function save() {
    if (!pack) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([pack.text], { type: 'application/json' }))
    a.download = `roadrelay-evidence-${pack.hash.slice(0, 8)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <section className="card copilot" aria-label="Co-pilot tools">
      <article>
        <h2>Voice calls</h2>
        <p>
          Speaks each confirmed hazard at 400, 200 and 100 m while the replay runs, in English,
          Hindi or Odia. Hands stay on the bars.
        </p>
        <button
          type="button"
          className="btn"
          aria-pressed={voice}
          onClick={() => {
            const next = !voice
            setVoice(next)
            if (next && !canSpeak())
              setNote('This browser cannot speak. The text below still updates.')
            else setNote('')
          }}
        >
          {voice ? <Volume2 /> : <VolumeX />}
          {voice ? 'Voice on' : 'Voice off'}
        </button>
        {sample && (
          <button type="button" className="btn" onClick={() => say(sample, lang)}>
            Hear the next call
          </button>
        )}
        <p className="live" role="status">
          {note || (last ? `Last call: ${last}` : 'No call yet. Press play on the ride.')}
        </p>
      </article>
      <article>
        <h2>Trip score</h2>
        <p className="big">
          {score}
          <small> / 100</small>
        </p>
        <p>
          Loses up to 20 points for each hazard passed faster than 30 km/h. It updates as the replay
          passes hazards.
        </p>
        <ul>
          {items.length === 0 ? (
            <li>No hazards passed yet.</li>
          ) : (
            items.slice(0, 5).map((i, n) => (
              <li key={`${i.title}-${i.speed}-${n}`}>
                {i.title} at {i.speed} km/h · −{i.penalty.toFixed(0)}
              </li>
            ))
          )}
        </ul>
        <button
          type="button"
          className="btn"
          disabled={items.length === 0}
          onClick={() => keep(tripEntry(score, items.length, Date.now()), setTripNote)}
        >
          Save this trip
        </button>
        {(tripNote || !account.user) && (
          <p className="live" role="status">
            {tripNote || 'Not signed in. History is optional.'}{' '}
            {!account.user && <a href="#account">Sign in</a>}
          </p>
        )}
        <p className="note">Illustrative formula. Not validated. Not for insurance.</p>
      </article>
      <article>
        <h2>Evidence pack</h2>
        <p>
          Bundles the ride position, confirmed hazards, handoffs and the last 12 events into one
          file with a SHA-256 digest, so later edits show.
        </p>
        <button type="button" className="btn dark" onClick={build}>
          Build pack now
        </button>
        {pack && (
          <>
            <p className="live" role="status">
              Digest {pack.hash.slice(0, 16)}… · {pack.text.length.toLocaleString('en-IN')} bytes
            </p>
            <ShareButton
              label="Share ride record"
              text={() => {
                let events = 0
                try {
                  events = JSON.parse(pack.text).recentEvents.length
                } catch {
                  /* The count is optional. */
                }
                return evidenceText(pack.hash, events, Date.now())
              }}
            />
            <details className="techCopy">
              <summary>Technical copy for an insurer or the police</summary>
              <p className="hint">
                The full record as a file. Keep it unedited. The reference changes if it is.
              </p>
              <button type="button" className="btn" onClick={save}>
                <Download />
                Download JSON
              </button>
            </details>
            <button
              type="button"
              className="btn"
              onClick={() =>
                keep(evidenceEntry(pack.hash, pack.text.length, Date.now()), setPackNote)
              }
            >
              Save digest to history
            </button>
          </>
        )}
        {packNote && (
          <p className="live" role="status">
            {packNote}
          </p>
        )}
        <p className="note">
          Simulated telemetry. No video. The digest proves the file is unchanged, not that events
          happened.
        </p>
      </article>
    </section>
  )
}

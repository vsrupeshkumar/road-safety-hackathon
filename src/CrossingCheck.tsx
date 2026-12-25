import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, RotateCcw } from 'lucide-react'
import './crossing.css'
import { CrossingPoll } from './CrossingPoll.tsx'
import { CrossingReplayFile } from './CrossingReplayFile.tsx'
import { CrossingSite, type Note } from './CrossingSite.tsx'
import { CrossingPeople } from './CrossingPeople.tsx'
import { CrossingTrial } from './CrossingTrial.tsx'
import { CrossingView, Tally } from './CrossingView.tsx'
import { answerFor, dateTime, frameAt, profiles, secs, whole, wholeNumber } from './CrossingWords.tsx'
import { reviewStatus } from './crossing.ts'
import { createRepository, storeKey } from './crossingPack.ts'
import { pollMs, riderEnd } from './effectiveness.ts'
import { crossingCase, replay, scenarioEpochMs } from './evaluate/crossing.ts'

const preset = crossingCase('preset', 'Preset 13')
const { rider: presetRider, reports: presetReports } = preset.inputs
const approachMs = presetRider.startAt
const normalDelay = presetReports[2].uploadMs
const maxDelay = 600_000

type Inputs = {
  third: boolean
  disconnected: boolean
  /** The expiry instant the rehearsal clock was moved to, or null for the normal morning. */
  expiredAt: number | null
  reverse: boolean
  stale: boolean
  phase: number
  delay: number
}
const startInputs: Inputs = {
  third: false, disconnected: false, expiredAt: null, reverse: false, stale: false,
  phase: presetRider.pollPhaseMs, delay: normalDelay,
}

/** Asks the real worker whether every file of this build is stored on the device. */
function useDevice() {
  const [online, setOnline] = useState(navigator.onLine)
  const [stored, setStored] = useState(false)
  useEffect(() => {
    let gone = false
    const ask = async () => {
      if (!('serviceWorker' in navigator)) return
      const worker = (await navigator.serviceWorker.ready).active
      if (gone || !worker) return
      const channel = new MessageChannel()
      channel.port1.onmessage = (e) => {
        channel.port1.close()
        if (!gone) setStored(e.data?.ready === true)
      }
      worker.postMessage({ type: 'roadrelay:check' }, [channel.port2])
    }
    const net = () => {
      setOnline(navigator.onLine)
      ask().catch(() => {})
    }
    net()
    addEventListener('online', net)
    addEventListener('offline', net)
    return () => {
      gone = true
      removeEventListener('online', net)
      removeEventListener('offline', net)
    }
  }, [])
  return { online, stored }
}

function Challenge({ on, title, effect, disabled, onClick }: { on: boolean; title: string; effect: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" className="cxToggle" aria-pressed={on} disabled={disabled} onClick={onClick}>
      <i aria-hidden="true" />
      <span>
        <b>{title}</b>
        <small>{effect}</small>
      </span>
    </button>
  )
}

// “Test a blind crossing”: one question, one answer, three ways to try to break it. Every
// result on this page is recomputed by the same policy the command line uses.
export function CrossingCheck() {
  const repo = useMemo(() => createRepository(() => localStorage), [])
  const [loaded, setLoaded] = useState(() => repo.load())
  const [inputs, setInputs] = useState(startInputs)
  const [phaseText, setPhaseText] = useState(String(startInputs.phase))
  const [delayText, setDelayText] = useState(String(startInputs.delay))
  const [note, setNoteState] = useState<Note>(null)
  const [spoken, setSpoken] = useState('')
  const { online, stored } = useDevice()
  const { store } = loaded

  useEffect(() => {
    // Another tab changed the rehearsal data.
    const changed = (e: StorageEvent) => {
      if (e.key === storeKey || e.key === null) setLoaded(repo.load())
    }
    addEventListener('storage', changed)
    return () => removeEventListener('storage', changed)
  }, [repo])

  const setNote = (n: Note) => {
    setNoteState(n)
    setSpoken(n ? n.text : '')
  }
  const change = (part: Partial<Inputs>) => setInputs((i) => ({ ...i, ...part }))
  const restart = () => {
    setInputs(startInputs)
    setPhaseText(String(startInputs.phase))
    setDelayText(String(startInputs.delay))
    setSpoken('Back to the starting case.')
  }

  const epochMs = inputs.expiredAt === null ? scenarioEpochMs : inputs.expiredAt - approachMs
  const now = epochMs + approachMs
  const c = useMemo(() => {
    // A draft is on the phone too. The policy must be the one to refuse it.
    const { records, draft } = store
    const sites = draft && !records.some((r) => r.siteId === draft.siteId) ? [...records, draft] : records
    return crossingCase('crossing-check', 'Blind crossing, replayed in the lab', {
      reports: inputs.third ? 3 : 2,
      thirdUploadMs: inputs.third ? inputs.delay : undefined,
      pollPhaseMs: inputs.phase,
      sites,
      recipientOfflineFromMs: inputs.disconnected ? approachMs : null,
      reverse: inputs.reverse,
      // A few good fixes, then nothing until the ride is over.
      outages: inputs.stale ? [[approachMs + 15_000, riderEnd(presetRider) + 1]] : undefined,
      epochMs,
    })
  }, [inputs, store, epochMs])
  const both = useMemo(() => replay(c), [c])
  const alone = useMemo(() => replay(c, { useSites: false }), [c])
  const answer = answerFor(both, alone)

  const reviewed = store.records.filter((r) => r.state === 'reviewed')
  const anyValid = reviewed.some((r) => reviewStatus(r, now) === 'valid')
  // A longer review can arrive while the clock stands at an old expiry. Then nothing is expired.
  const expired = inputs.expiredAt !== null && !anyValid
  const cutPoll = inputs.disconnected ? frameAt(both.frames, approachMs).snapshotPollMs : null

  const changes = [
    inputs.third && 'Third report put back',
    inputs.disconnected && `Rider’s phone has no data from ${secs(approachMs)}`,
    inputs.expiredAt !== null && `Rehearsal clock moved to ${dateTime(now)}`,
    inputs.reverse && 'Rider comes from Vani Vihar',
    inputs.stale && `GPS stops at ${secs(approachMs + 15_000)}`,
    inputs.phase !== startInputs.phase && `Phone’s first ask at ${whole(inputs.phase)} ms`,
    inputs.third && inputs.delay !== normalDelay && `Third report takes ${whole(inputs.delay)} ms`,
    store.records.length > 0 && 'Site review on this phone',
  ].filter((x): x is string => !!x)

  const jump = (id: string) => {
    const el = document.getElementById(id)
    el?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
    el?.focus({ preventScroll: true })
  }
  const phaseOk = wholeNumber(phaseText, pollMs - 1) !== null
  const delayOk = wholeNumber(delayText, maxDelay) !== null

  return (
    <div className="crossingCheck">
      <header className="cxHead">
        <p className="cxBadge">Simulation. Not a surveyed location.</p>
        <h1 id="cxTitle" tabIndex={-1}>Will the first rider be warned about a blind crossing?</h1>
        <p>
          The group warns riders only after three different people report the same place.{' '}
          {inputs.third ? 'Here, all three reports arrive.' : 'Here, two have reported it and the third report never arrives.'}
        </p>
      </header>

      <div className="sr" role="status" aria-atomic="false">
        <p>{answer.head}. {profiles(answer.count)}. {answer.reason}</p>
        <p>{spoken}</p>
      </div>

      <section className="cxTop" aria-label="Answer and challenges">
        <div className="cxAnswer" data-tone={answer.tone} id="cxAnswer" tabIndex={-1}>
          <h2>{answer.tone === 'warned' ? 'Yes' : 'No'}</h2>
          <p className="cxAnswerHead">{answer.head}</p>
          <p className="cxVotes">
            <Tally count={answer.count} /> <b>{profiles(answer.count)}</b> reported it
          </p>
          <p className="cxAnswerWhy">{answer.reason}</p>
          <button type="button" className="btn dark" onClick={() => jump('cxSiteTitle')}>
            {store.records.length ? 'See the site review' : 'Now check the site while parked'} <ArrowDown aria-hidden="true" />
          </button>
        </div>
        <div className="cxChallenges">
          <h2>Try to break it</h2>
          <Challenge
            on={!inputs.third} title="Remove the third report"
            effect={inputs.third ? 'Off. All three reports arrive.' : 'On. Only two reports exist.'}
            onClick={() => change({ third: !inputs.third })}
          />
          <Challenge
            on={inputs.disconnected} title="Disconnect the rider"
            effect={
              cutPoll === null
                ? 'Off. The rider’s phone has data.'
                : `On. The phone keeps only its last update, from ${secs(cutPoll)}.`
            }
            onClick={() => change({ disconnected: !inputs.disconnected })}
          />
          <Challenge
            on={expired} title="Expire the review" disabled={!expired && !anyValid}
            effect={
              expired
                ? `On. The clock is at the expiry, ${dateTime(now)}.`
                : anyValid ? 'Off. The review is still valid.' : 'Needs a valid review on this phone first.'
            }
            onClick={() => change({ expiredAt: expired ? null : Math.max(...reviewed.map((r) => r.expiresAtMs)) })}
          />
        </div>
        <div className="cxChanged">
          <p>
            <b>{changes.length ? 'Changed:' : 'Nothing changed.'}</b>{' '}
            {changes.length ? `${changes.join('. ')}.` : 'This is the starting case.'} Road, speed and GPS noise stay the same.
          </p>
          <button type="button" className="btn" onClick={restart}><RotateCcw aria-hidden="true" /> Start over</button>
        </div>
        <details className="cxMore">
          <summary>More inputs</summary>
          <div className="cxMoreGrid">
          <label className="cxTick">
            <input type="checkbox" checked={inputs.reverse} onChange={(e) => change({ reverse: e.target.checked })} />
            <span>Reverse the approach <small>The same ride, mirrored, from Vani Vihar</small></span>
          </label>
          <label className="cxTick">
            <input type="checkbox" checked={inputs.stale} onChange={(e) => change({ stale: e.target.checked })} />
            <span>Lose GPS on the way <small>Positions stop {secs(15_000)} into the approach</small></span>
          </label>
          <div className="cxField">
            <label htmlFor="cxMainPhase">When the phone asks (0 to {pollMs - 1} ms into each 5 s)</label>
            <input
              id="cxMainPhase" type="number" min={0} max={pollMs - 1} step={1} value={phaseText}
              aria-invalid={phaseOk ? undefined : true} aria-describedby={phaseOk ? undefined : 'cxMainPhaseError'}
              onChange={(e) => {
                setPhaseText(e.target.value)
                const n = wholeNumber(e.target.value, pollMs - 1)
                if (n !== null) change({ phase: n })
              }}
            />
            {phaseOk ? null : <p id="cxMainPhaseError" className="cxError">Enter whole milliseconds from 0 to {pollMs - 1}.</p>}
          </div>
          <div className="cxField">
            <label htmlFor="cxMainDelay">Third report’s delay (ms)</label>
            <input
              id="cxMainDelay" type="number" min={0} max={maxDelay} step={1} value={delayText} disabled={!inputs.third}
              aria-invalid={delayOk ? undefined : true} aria-describedby="cxMainDelayHint"
              onChange={(e) => {
                setDelayText(e.target.value)
                const n = wholeNumber(e.target.value, maxDelay)
                if (n !== null) change({ delay: n })
              }}
            />
            <p id="cxMainDelayHint" className={delayOk ? 'cxNote' : 'cxError'}>
              {!delayOk ? `Enter whole milliseconds from 0 to ${maxDelay}.` : inputs.third ? `Normal is ${whole(normalDelay)} ms.` : 'Put the third report back to use this.'}
            </p>
          </div>
          </div>
        </details>
      </section>

      <CrossingView key={JSON.stringify(c.inputs) + c.epochMs} c={c} alone={alone} both={both} />

      <CrossingSite
        loaded={loaded} now={now} count={both.peakCommunityCount} note={note} setNote={setNote}
        see={() => jump('cxAnswer')}
        commit={async (transition) => {
          const saved = await repo.commit(transition).catch(() => repo.commitNow(transition))
          setLoaded(saved.ok ? { store: saved.store, status: 'ready' } : repo.load())
          return saved
        }}
        clear={() => {
          const ok = repo.reset()
          setLoaded(repo.load())
          if (ok) change({ expiredAt: null })
          return ok
        }}
      />

      <CrossingPoll />

      <CrossingTrial />

      <CrossingPeople />

      <CrossingReplayFile c={c} both={both} say={setSpoken} />

      <p className="cxDevice">
        <b>This device:</b> {online ? 'network on' : 'network off'}.{' '}
        {stored ? 'This page is stored here. Turn on flight mode, reload, and it still works.' : 'This page is not stored for offline use yet.'}{' '}
        “Disconnect the rider” changes only the simulated phone.
      </p>
    </div>
  )
}

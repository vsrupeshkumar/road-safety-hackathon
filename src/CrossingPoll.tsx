import { useDeferredValue, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Phone } from './CrossingView.tsx'
import { exact, frameAt, lastChance, profiles, useWidth, whole, wholeNumber } from './CrossingWords.tsx'
import { pollMs } from './effectiveness.ts'
import { crossingCase, pollEdges, previousPoll, replay, type Replay } from './evaluate/crossing.ts'

const base = crossingCase('poll-edge', 'Third report near a poll')
const normalDelay = base.inputs.reports[2].uploadMs
const defaultPhase = base.inputs.rider.pollPhaseMs
type Row = { at: number; text: string; mark?: 'poll' | 'warn' | 'brake' | 'receipt' }

function Zoom({ rows, t, from, to, polls, gap }: { rows: Row[]; t: number; from: number; to: number; polls: number[]; gap: number }) {
  const [ref, w] = useWidth<HTMLDivElement>()
  const x = (ms: number) => 10 + ((ms - from) / (to - from)) * (w - 20)
  const at = (mark: Row['mark']) => rows.find((r) => r.mark === mark)?.at
  const receipt = at('receipt')
  const warn = at('warn')
  const brake = at('brake')
  const wide = polls.length > 12
  return (
    <div ref={ref} className="cxTime">
      <svg style={{ width: w, height: 150 }} viewBox={`0 0 ${w} 150`} aria-hidden="true">
        <text x={0} y={32} className="cxStrong">Phone asks</text>
        <path d={`M0 48H${w}`} className="cxFaint" />
        {polls.map((p) => (
          <g key={p}>
            <circle cx={x(p)} cy={48} r={wide ? 2.5 : 5} className="cxPoll" />
            {wide || x(p) + 60 > w ? null : <text x={x(p) + 8} y={66}>{(p / 1000).toFixed(1)} s</text>}
          </g>
        ))}
        <path d={`M0 96H${w}`} className="cxFaint" />
        {receipt !== undefined && receipt >= from ? (
          <>
            <path d={`M${x(receipt)} 54V96`} className="cxReceiptLine" />
            <rect x={x(receipt) - 5} y={91} width={10} height={10} className="cxReceipt" />
            <text x={Math.min(Math.max(x(receipt), 76), w - 76)} y={118} textAnchor="middle" className="cxStrong">
              Report lands{gap === 0 ? ' just in time' : ` ${whole(gap)} ms later`}
            </text>
          </>
        ) : null}
        {warn !== undefined && warn >= from ? <circle cx={x(warn)} cy={96} r={9} className="cxWarn" /> : null}
        {brake !== undefined ? (
          <g className="cxBrake">
            <path d={`M${x(brake)} 20V124`} />
            <text x={x(brake) + 2} y={13} textAnchor="end">Braking has to start</text>
          </g>
        ) : null}
        <path d={`M0 130H${w}`} className="cxAxis" />
        {t >= from && t <= to ? (
          <g className="cxNow" transform={`translate(${x(t)} 0)`}>
            <path d="M0 20V130" />
            <path d="M-6 130h12l-6 -8z" />
          </g>
        ) : null}
        <text x={0} y={147}>{exact(from)}</text>
        <text x={w} y={147} textAnchor="end">{exact(to)}</text>
      </svg>
    </div>
  )
}

const lead = (r: Replay) =>
  r.community.marginMs === null || r.community.outcome === 'missed'
    ? 'No warning'
    : `${exact(Math.abs(r.community.marginMs))}${r.community.marginMs < 0 ? ' late' : ''}`
const orNone = (ms: number | null) => (ms === null ? 'None' : exact(ms))

export function CrossingPoll() {
  const [phaseText, setPhaseText] = useState(String(defaultPhase))
  const phase = wholeNumber(phaseText, pollMs - 1)
  const [goodPhase, setGoodPhase] = useState(defaultPhase)
  const slowPhase = useDeferredValue(goodPhase)
  // Both sides of every poll are replayed, and only the poll that changes the outcome is kept.
  const edge = useMemo(
    () => pollEdges(crossingCase('poll-edge', base.title, { pollPhaseMs: slowPhase })).at(-1) ?? null,
    [slowPhase],
  )
  const [delayText, setDelayText] = useState(() => String(edge?.onTime.uploadMs ?? normalDelay))
  const typed = wholeNumber(delayText, 600_000)
  const [delay, setDelay] = useState(() => edge?.onTime.uploadMs ?? normalDelay)
  const [at, setAt] = useState<number | null>(null)

  const c = useMemo(() => crossingCase('poll-edge', base.title, { pollPhaseMs: goodPhase, thirdUploadMs: delay }), [goodPhase, delay])
  const run = useMemo(() => replay(c, { useSites: false }), [c])
  const normal = useMemo(
    () => replay(crossingCase('poll-normal', base.title, { pollPhaseMs: goodPhase }), { useSites: false }),
    [goodPhase],
  )
  const { rider, reports } = c.inputs
  const receipt = reports[2].observedAt + delay
  const before = previousPoll(rider, receipt)
  const after = before + pollMs
  const warned = run.community.outcome === 'timely'
  const { brakeAtMs, firstAheadMs, arriveAtMs } = run.community

  const rows: Row[] = [
    { at: reports[2].observedAt, text: 'The third rider sees the crossing and reports it.' },
    { at: receipt, text: 'The report reaches the server.', mark: 'receipt' as const },
    { at: before, text: before === receipt ? 'The phone asks and gets the report in the same millisecond.' : 'The phone asks. The third report is not there yet.', mark: 'poll' as const },
    { at: after, text: before === receipt ? 'The phone asks again.' : 'The phone asks again and gets the third report.', mark: 'poll' as const },
    ...(run.clientQuorumMs === null ? [] : [{ at: run.clientQuorumMs, text: `The phone’s first decision with ${profiles(3)}.` }]),
    ...(firstAheadMs === null ? [] : [{ at: firstAheadMs, text: 'First warning that points ahead.', mark: 'warn' as const }]),
    ...(brakeAtMs === null ? [] : [{ at: brakeAtMs, text: 'Modelled braking has to start.', mark: 'brake' as const }]),
  ].sort((a, b) => a.at - b.at)
  const decisive = run.community.outcome === 'timely' ? (firstAheadMs as number) : lastChance(run).atMs
  const t = at ?? decisive
  const frame = frameAt(run.frames, t)
  const to = (arriveAtMs ?? after) + 1600
  const from = Math.min(before, (brakeAtMs ?? after) - 9000) - 1500
  const polls: number[] = []
  for (let p = previousPoll(rider, to); p >= from; p -= pollMs) polls.unshift(p)
  const choose = (ms: number) => {
    setDelay(ms)
    setDelayText(String(ms))
    setAt(null)
  }
  const late = !!edge && delay === edge.oneMsLater.uploadMs
  const onEdge = !!edge && (late || delay === edge.onTime.uploadMs)
  const previousRow = rows.filter((r) => r.at < t).at(-1)
  const nextRow = rows.find((r) => r.at > t)

  return (
    <section className="cxPollPanel" aria-labelledby="cxPollTitle">
      <h2 id="cxPollTitle">What if the third report is one millisecond late?</h2>
      <p className="cxLead">
        A second test. This time all three reports arrive and no site review is used. The phone asks the group for news every five
        seconds. If a report lands just after the phone asked, the phone hears about it five seconds later.
      </p>
      <div className="cxPollGrid">
        <div>
          <div className="cxVerdict" data-tone={warned ? 'warned' : 'silent'}>
            <strong>{warned ? `Warned ${lead(run)} before braking has to start` : 'No warning in time'}</strong>
            <p>
              {before === receipt
                ? 'The report landed in the same millisecond the phone asked.'
                : `The report landed ${whole(receipt - before)} ms after the phone asked. The phone waited ${whole(after - receipt)} ms more to hear about it.`}
            </p>
          </div>
          <div className="cxRow">
            <button
              type="button" className="cxToggle" aria-pressed={late} disabled={!edge}
              onClick={() => edge && choose(late ? edge.onTime.uploadMs : edge.oneMsLater.uploadMs)}
            >
              <i aria-hidden="true" />
              <span>
                <b>Move receipt past the poll</b>
                <small>Third report takes {whole(delay)} ms to arrive</small>
              </span>
            </button>
            <button
              type="button" className="btn" aria-disabled={edge && !onEdge ? undefined : true}
              onClick={() => edge && !onEdge && choose(edge.onTime.uploadMs)}
            >
              Go to the edge
            </button>
          </div>
          <div className="cxPair">
            <div className="cxField">
              <label htmlFor="cxDelay">Third report’s delay (ms)</label>
              <input
                id="cxDelay" type="number" min={0} max={600000} step={1} value={delayText}
                aria-invalid={typed === null ? true : undefined} aria-describedby={typed === null ? 'cxDelayError' : undefined}
                onChange={(e) => {
                  setDelayText(e.target.value)
                  const n = wholeNumber(e.target.value, 600_000)
                  if (n === null) return
                  setDelay(n)
                  setAt(null)
                }}
              />
              {typed === null ? <p id="cxDelayError" className="cxError">Enter whole milliseconds from 0 to 600000. Still showing {whole(delay)} ms.</p> : null}
            </div>
            <div className="cxField">
              <label htmlFor="cxPhase">When the phone asks (0 to {pollMs - 1} ms into each 5 s)</label>
              <input
                id="cxPhase" type="number" min={0} max={pollMs - 1} step={1} value={phaseText}
                aria-invalid={phase === null ? true : undefined} aria-describedby={phase === null ? 'cxPhaseError' : 'cxEdge'}
                onChange={(e) => {
                  setPhaseText(e.target.value)
                  const n = wholeNumber(e.target.value, pollMs - 1)
                  if (n === null) return
                  setGoodPhase(n)
                  setAt(null)
                }}
              />
              {phase === null ? <p id="cxPhaseError" className="cxError">Enter whole milliseconds from 0 to {pollMs - 1}.</p> : null}
            </div>
          </div>
          <p id="cxEdge" className="cxNote">
            {edge
              ? `Found by replaying both sides of every ask: ${whole(edge.onTime.uploadMs)} ms still warns, ${whole(edge.oneMsLater.uploadMs)} ms does not.`
              : 'With these settings no single millisecond changes the result.'}
          </p>
        </div>
        <Phone frame={frame} title={`What the phone shows at ${exact(t)}`} />
      </div>
      <Zoom rows={rows} t={t} from={from} to={to} polls={polls} gap={receipt - before} />
      <div className="cxTransport">
        <button type="button" className="btn dark" onClick={() => setAt(decisive)}>Skip to the decision</button>
        <button type="button" className="btn" aria-disabled={previousRow ? undefined : true} onClick={() => previousRow && setAt(previousRow.at)}>
          <ChevronLeft aria-hidden="true" /> Earlier step
        </button>
        <button type="button" className="btn" aria-disabled={nextRow ? undefined : true} onClick={() => nextRow && setAt(nextRow.at)}>
          Later step <ChevronRight aria-hidden="true" />
        </button>
        <output className="cxClock" aria-live="off">{exact(t)}</output>
      </div>
      <div className="cxText">
        <div>
          <h3>Step by step</h3>
          <ol className="cxMoments" aria-label="Poll events">
            {rows.map((r, i) => (
              <li key={`${r.at}-${i}`} data-mark={r.mark} aria-current={r.at === t ? 'step' : undefined}>
                <time>{exact(r.at)}</time>
                <span>{r.text}</span>
              </li>
            ))}
          </ol>
          {firstAheadMs === null ? <p className="cxNote">First warning that points ahead: none in this run.</p> : null}
        </div>
        <div>
          <h3>Beside a normal delay</h3>
          <table className="cxTable">
            <thead>
              <tr>
                <td />
                <th scope="col">Normal, {whole(normalDelay)} ms</th>
                <th scope="col">This run, {whole(delay)} ms</th>
              </tr>
            </thead>
            <tbody>
              <tr><th scope="row">Server has three reports</th><td>{orNone(normal.serverQuorumMs)}</td><td>{orNone(run.serverQuorumMs)}</td></tr>
              <tr><th scope="row">Phone has three reports</th><td>{orNone(normal.clientQuorumMs)}</td><td>{orNone(run.clientQuorumMs)}</td></tr>
              <tr><th scope="row">First warning ahead</th><td>{orNone(normal.community.firstAheadMs)}</td><td>{orNone(firstAheadMs)}</td></tr>
              <tr><th scope="row">Time left before braking</th><td>{lead(normal)}</td><td>{lead(run)}</td></tr>
            </tbody>
          </table>
          <p className="cxNote">
            We built this edge on purpose. It is not a typical network delay, and it says nothing about how often this happens on a real road.
          </p>
        </div>
      </div>
    </section>
  )
}

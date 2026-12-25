import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, WifiOff } from 'lucide-react'
import {
  frameAt, metres, momentsOf, profiles, quorum, recordWords, secs, exact, towards, useWidth, viewEnd, whole,
} from './CrossingWords.tsx'
import { crossingSettings } from './crossing.ts'
import { trueM } from './effectiveness.ts'
import type { CrossingCase, Frame, Replay } from './evaluate/crossing.ts'

const speed = 8

export function Tally({ count }: { count: number }) {
  return (
    <span className="cxTally" aria-hidden="true">
      {Array.from({ length: quorum }, (_, i) => (
        <i key={i} data-on={i < count} />
      ))}
    </span>
  )
}

/** Only what this handset holds at this moment. It takes a frame and nothing else, so the
 * true position, the braking point and later reports cannot reach it. */
export function Phone({ frame, title = 'What the phone shows' }: { frame: Frame; title?: string }) {
  const { decision, online, snapshotPollMs, atMs, communityCount } = frame
  const near = decision.site.state === 'nearby' || decision.community.state === 'nearby'
  return (
    <section className="cxPhone" aria-label={title}>
      <h3>{title}</h3>
      <div className="cxScreen">
        <p className="cxPhoneBar">
          <span>{online ? 'Connected' : <><WifiOff aria-hidden="true" /> No data</>}</span>
          <span>{snapshotPollMs === null ? 'No update yet' : `Updated ${secs(atMs - snapshotPollMs)} ago`}</span>
        </p>
        {decision.advisories.length ? (
          decision.advisories.map((a) => (
            <div key={a.text + a.source} className="cxAdvisory">
              <strong>{a.text}</strong>
              <span>About {whole(Math.max(10, Math.round(a.gapM / 10) * 10))} m</span>
              <small>{a.source}</small>
            </div>
          ))
        ) : (
          <div className="cxQuiet">
            <strong>
              {near ? 'Direction uncertain' : frame.confirmed ? 'No warning ahead' : 'No confirmed community warning'}
            </strong>
            <small>No warning does not mean the road is safe.</small>
          </div>
        )}
        <dl>
          <div>
            <dt>Riders’ reports</dt>
            <dd>
              <Tally count={communityCount} /> {profiles(communityCount)}
            </dd>
          </div>
          <div>
            <dt>Site review</dt>
            <dd>{recordWords[decision.site.reason]}</dd>
          </div>
        </dl>
      </div>
    </section>
  )
}

function Strip({ c, t }: { c: CrossingCase; t: number }) {
  const [ref, w] = useWidth<HTMLDivElement>()
  const { rider } = c.inputs
  const crossing = c.truth.hazards[0].m
  // The view always holds 950 m and is mirrored with the direction of travel.
  const [from, to] = rider.dir === 1 ? [3080, 4060] : [2 * crossing - 4060, 2 * crossing - 3080]
  const pad = 10
  const x = (m: number) => pad + ((m - from) / (to - from)) * (w - 2 * pad)
  const at = trueM(rider, t)
  const ahead = at + rider.dir * crossingSettings.horizonM
  const site = c.inputs.sites.find((s) => s.state !== 'withdrawn') ?? c.inputs.sites[0]
  const ticks = [3200, 3400, 3600, 3800, 4000, 4200, 4400, 4600].filter((m) => m >= from && m <= to && (w > 480 || m % 400 === 0))
  const middle = site ? x((site.fromM + site.toM) / 2) : 0
  const clampX = Math.min(Math.max(x(at), 16), w - 16)
  const text =
    `The rider is ${whole(Math.max(0, Math.round((crossing - at) * rider.dir)))} m before the crossing at ${whole(crossing)} m, riding from ${towards(rider.dir)}.` +
    (site ? ` The site record covers ${metres(site.fromM, site.toM)}.` : ' No site record is on the phone.')
  return (
    <figure className="cxStrip" ref={ref}>
      <svg style={{ width: w, height: 158 }} viewBox={`0 0 ${w} 158`} aria-hidden="true">
        <defs>
          <pattern id="cxHatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="7" height="7" className="cxHatchBase" />
            <rect width="3" height="7" className="cxHatchLine" />
          </pattern>
        </defs>
        <g className="cxHorizon">
          <path d={`M${x(at)} 40V34H${Math.min(Math.max(x(ahead), 0), w)}${x(ahead) < w && x(ahead) > 0 ? 'V40' : ''}`} />
          <text x={Math.min(Math.max((x(at) + Math.min(Math.max(x(ahead), 0), w)) / 2, 62), w - 62)} y={28} textAnchor="middle">
            500 m look-ahead
          </text>
        </g>
        <rect x={0} y={48} width={w} height={50} className="cxRoad" />
        <path d={`M0 73H${w}`} className="cxDash" />
        {site ? <rect x={x(site.fromM)} y={44} width={Math.max(4, x(site.toM) - x(site.fromM))} height={58} fill="url(#cxHatch)" className="cxSite" /> : null}
        <g className="cxZebra">
          {[50, 58, 66, 74, 82, 90].map((y) => (
            <rect key={y} x={x(crossing) - 5} y={y} width={10} height={5} />
          ))}
        </g>
        <g transform={`translate(${clampX} 73)`} className="cxRider">
          <circle r={14} />
          <path d={rider.dir === 1 ? 'M-5 -7L7 0L-5 7Z' : 'M5 -7L-7 0L5 7Z'} />
        </g>
        <text x={Math.min(Math.max(clampX, 24), w - 24)} y={116} textAnchor="middle" className="cxStrong">Rider</text>
        {Math.abs(x(crossing) - clampX) > 62 ? (
          <text x={Math.min(Math.max(site ? middle : x(crossing), 30), w - 30)} y={116} textAnchor="middle" className="cxStrong">Crossing</text>
        ) : null}
        <path d={`M0 126H${w}`} className="cxAxis" />
        {ticks.map((m) => (
          <g key={m}>
            <path d={`M${x(m)} 126v5`} className="cxAxis" />
            <text x={x(m)} y={145} textAnchor="middle">{whole(m)} m</text>
          </g>
        ))}
      </svg>
      <figcaption>
        <span className="cxKeys">
          <span><i className="cxKeyZebra" aria-hidden="true" /> True crossing</span>
          {site ? <span><i className="cxKeySite" aria-hidden="true" /> Site record</span> : null}
          <span>{rider.dir === 1 ? 'Baramunda → Vani Vihar' : 'Baramunda ← Vani Vihar'}</span>
        </span>
        <span>{text}</span>
      </figcaption>
    </figure>
  )
}

type Lane = { name: string; replay: Replay; score: Replay['any'] }
function TimeAxis({ lanes, t, end, go }: { lanes: Lane[]; t: number; end: number; go: (at: number) => void }) {
  const [ref, w] = useWidth<HTMLDivElement>()
  const both = lanes[1].replay
  const start = both.frames[0].atMs - 5000
  const pad = 8
  const x = (ms: number) => pad + ((ms - start) / (end - start)) * (w - 2 * pad)
  const now = frameAt(both.frames, t)
  const polls = [...new Set(both.frames.filter((f) => f.atMs <= end).map((f) => f.previousPollMs))]
  const last = both.frames.at(-1) as Frame
  const { brakeAtMs, arriveAtMs } = both.any
  const step = w > 520 ? 10000 : 20000
  const ticks: number[] = []
  for (let s = Math.ceil(start / step) * step; s <= end; s += step) ticks.push(s)
  const height = 216
  const bars = lanes.map(({ name, replay, score }, i) => {
    const first = score.firstAheadMs
    const shown = replay.frames.filter((f) => f.decision.advisories.length && f.atMs <= end)
    const until = Math.min(end, (shown.at(-1)?.atMs ?? 0) + 1000)
    return {
      name, first, y: 66 + i * 58,
      width: first === null ? 0 : Math.max(3, x(until) - x(first)),
      early: score.marginMs !== null && score.marginMs > 0 ? secs(score.marginMs) : null,
    }
  })
  return (
    <div ref={ref} className="cxTime">
      <svg style={{ width: w, height }} viewBox={`0 0 ${w} ${height}`} aria-hidden="true">
        <path d={`M0 48H${w}`} className="cxFaint" />
        {polls.map((p) => {
          const got = last.snapshotPollMs === null || p <= last.snapshotPollMs
          return got ? (
            <circle key={p} cx={x(p)} cy={48} r={p === now.snapshotPollMs ? 6 : 2.5} className={p === now.snapshotPollMs ? 'cxPollLast' : 'cxPoll'} />
          ) : (
            <path key={p} d={`M${x(p) - 3} 45l6 6m0 -6l-6 6`} className="cxPollNone" />
          )
        })}
        {bars.map((b) => (
          <g key={b.name}>
            <rect x={0} y={b.y + 20} width={w} height={26} className="cxLane" />
            {b.first === null ? null : <rect x={x(b.first)} y={b.y + 20} width={b.width} height={26} className="cxBar" />}
          </g>
        ))}
        {brakeAtMs !== null ? <path d={`M${x(brakeAtMs)} 20V${height - 26}`} className="cxBrakeLine" /> : null}
        {arriveAtMs !== null && arriveAtMs <= end ? <path d={`M${x(arriveAtMs)} 20V${height - 26}`} className="cxArrive" /> : null}
        <path d={`M0 ${height - 26}H${w}`} className="cxAxis" />
        <g className="cxNow" transform={`translate(${x(t)} 0)`}>
          <path d={`M0 20V${height - 26}`} />
          <path d={`M-6 ${height - 26}h12l-6 -8z`} />
        </g>
        <g className="cxHalo">
          <text x={0} y={32} className="cxStrong">Phone asks for reports</text>
          {bars.map((b) => (
            <g key={b.name}>
              <text x={0} y={b.y + 14} className="cxStrong">{b.name}</text>
              {b.first === null ? (
                <text x={8} y={b.y + 38} className="cxInLane">No advisory</text>
              ) : b.early && b.width > 130 ? (
                <text x={x(b.first) + 9} y={b.y + 38} className="cxBarText cxInLane">Advisory, {b.early} early</text>
              ) : null}
            </g>
          ))}
          {brakeAtMs !== null ? (
            <text x={x(brakeAtMs) + 2} y={13} textAnchor="end" className="cxBrakeText">Braking has to start, {secs(brakeAtMs)}</text>
          ) : null}
        </g>
        {ticks.map((s) => (
          <g key={s}>
            <path d={`M${x(s)} ${height - 26}v5`} className="cxAxis" />
            <text x={Math.min(Math.max(x(s), 14), w - 14)} y={height - 7} textAnchor="middle">{s / 1000} s</text>
          </g>
        ))}
      </svg>
      <input
        type="range" className="cxRange" min={both.frames[0].atMs} max={end} step={1000} value={t}
        // Lined up with the axis above: a native thumb is about 16 px wide.
        style={{ marginLeft: x(both.frames[0].atMs) - 8, width: x(end) - x(both.frames[0].atMs) + 16 }}
        aria-label="Time in the approach" aria-valuetext={secs(t)}
        onChange={(e) => go(Number(e.target.value))}
      />
    </div>
  )
}

const laneText = (l: Lane) =>
  l.score.firstAheadMs === null
    ? 'no advisory'
    : `first advisory at ${exact(l.score.firstAheadMs)}${l.score.marginMs === null ? '' : `, ${secs(Math.abs(l.score.marginMs))} ${l.score.marginMs >= 0 ? 'before' : 'after'} braking has to start`}`

export function CrossingView({ c, alone, both }: { c: CrossingCase; alone: Replay; both: Replay }) {
  const start = both.frames[0].atMs
  const end = viewEnd(both)
  // Until someone moves it, the view rests on the moment that decides the answer.
  const decisive = both.any.firstAheadMs ?? both.any.brakeAtMs ?? end
  const [chosen, setChosen] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const t = chosen ?? decisive
  const moments = useMemo(() => momentsOf(c, both), [c, both])
  const latest = useRef(t)
  latest.current = t

  useEffect(() => {
    if (!playing) return
    // Without motion: jump from event to event instead of gliding.
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const id = setInterval(() => {
        const next = moments.find((m) => m.at > latest.current)
        if (next) setChosen(next.at)
        else setPlaying(false)
      }, 1500)
      return () => clearInterval(id)
    }
    let raf = 0
    let last = performance.now()
    const step = (now: number) => {
      const next = Math.min(end, latest.current + (now - last) * speed)
      last = now
      setChosen(next)
      if (next >= end) setPlaying(false)
      else raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [playing, end, moments])

  const go = (at: number) => {
    setPlaying(false)
    setChosen(at)
  }
  const before = moments.filter((m) => m.at < t).at(-1)
  const after = moments.find((m) => m.at > t)
  const lanes: Lane[] = [
    { name: 'Riders’ reports only', replay: alone, score: alone.community },
    { name: 'Reports + site review', replay: both, score: both.any },
  ]
  const frame = frameAt(both.frames, t)
  const current = moments.filter((m) => m.at <= t).at(-1)
  return (
    <section className="cxFollow" aria-labelledby="cxFollowTitle">
      <h2 id="cxFollowTitle">Follow the approach</h2>
      <div className="cxStage">
        <section className="cxReviewer" aria-labelledby="cxReviewerTitle">
          <h3 id="cxReviewerTitle">Reviewer view <small>Includes facts the phone cannot know</small></h3>
          <Strip c={c} t={t} />
          <TimeAxis lanes={lanes} t={t} end={end} go={go} />
          <div className="cxTransport">
            <button
              type="button" className="btn dark"
              onClick={() => {
                if (!playing && (chosen === null || t >= end)) setChosen(start)
                setPlaying(!playing)
              }}
            >
              {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />} {playing ? 'Pause' : 'Play'}
            </button>
            <button type="button" className="btn" aria-disabled={before ? undefined : true} onClick={() => before && go(before.at)}>
              <ChevronLeft aria-hidden="true" /> Previous event
            </button>
            <button type="button" className="btn" aria-disabled={after ? undefined : true} onClick={() => after && go(after.at)}>
              Next event <ChevronRight aria-hidden="true" />
            </button>
            <button type="button" className="btn" onClick={() => go(start)}>
              <RotateCcw aria-hidden="true" /> To the start
            </button>
            <output className="cxClock" aria-live="off">{secs(t)}</output>
          </div>
        </section>
        <Phone frame={frame} />
      </div>
      <div className="cxText">
        <div>
          <h3>In words</h3>
          <p>
            Riders’ reports only: {laneText(lanes[0])}. Reports + site review: {laneText(lanes[1])}. Last update the
            phone received: {frame.snapshotPollMs === null ? 'none' : exact(frame.snapshotPollMs)}.
          </p>
          <dl className="cxFacts">
            <div><dt>True crossing</dt><dd>{whole(c.truth.hazards[0].m)} m along the road</dd></div>
            <div><dt>Braking has to start</dt><dd>{both.any.brakeAtMs === null ? 'Not available' : exact(both.any.brakeAtMs)}</dd></div>
            <div><dt>Rider reaches the crossing</dt><dd>{both.any.arriveAtMs === null ? 'Not reached' : exact(both.any.arriveAtMs)}</dd></div>
            <div><dt>Advisory lead</dt><dd>{both.any.marginMs === null ? 'No advisory' : exact(both.any.marginMs)}</dd></div>
          </dl>
          <p className="cxNote">
            “Advisory” means the phone’s rule produced it at that time. This replay does not show that a rider saw,
            heard or understood it. Braking uses the project’s teaching model at {c.inputs.rider.kph} km/h.
          </p>
        </div>
        <div>
          <h3>Events in order</h3>
          <ol className="cxMoments">
            {moments.map((m, i) => (
              <li key={`${m.at}-${i}`} aria-current={m === current ? 'step' : undefined}>
                <time>{exact(m.at)}</time>
                <span><b>{m.who}</b> {m.text}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}

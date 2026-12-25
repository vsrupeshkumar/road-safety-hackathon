import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, Pause, Play, RotateCcw } from 'lucide-react'
import { conditionNames, conditions, runScenario, type Condition, type Outcome } from './effectiveness.ts'
import { fixtureVersion, presets } from './presets.ts'
import locked from './data/effectiveness.json'
import corro from './data/corroboration.json'
import { CrossingCheck } from './CrossingCheck.tsx'

const clock = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
const statusText: Record<Outcome['status'], string> = {
  timely: 'Before braking point',
  late: 'After braking point',
  missed: 'No warning',
  'not-eligible': 'Not on its path',
}
const methodNames: Record<string, string> = {
  fixed50: 'Fixed 50 m segments (live today)',
  shifted25: 'Two grids, 25 m apart',
  bounded: 'Bounded span, tightest group first',
  density: 'Density clusters (DBSCAN, 1-D)',
}

/** The part after “#lab=”: a known preset id, 'crossing', or '' for anything else. */
function target() {
  const [page, id = ''] = location.hash.slice(1).split('=')
  if (page !== 'lab') return ''
  return id === 'crossing' || presets.some((p) => p.id === id) ? id : ''
}

// Reviewer page: replays named synthetic scenarios through the production direction
// estimator and the live server's vote rules, then shows the locked batch results.
export function RelayLab() {
  const [id, setId] = useState(() => presets.find((p) => p.id === target())?.id ?? presets[0].id)
  const [show, setShow] = useState<Condition | 'all'>('all')
  const scenario = presets.find((p) => p.id === id) ?? presets[0]
  const run = useMemo(() => runScenario(scenario), [scenario])
  const end = run.timeline.length ? run.timeline[run.timeline.length - 1].at + 5000 : 60000
  const [t, setT] = useState(end)
  const [playing, setPlaying] = useState(false)
  const raf = useRef(0)

  useEffect(() => {
    // A deep link moves the reader, and the keyboard, to what it names.
    const follow = () => {
      const to = target()
      if (!to) return
      if (to === 'crossing') {
        scrollTo(0, 0)
        document.getElementById('cxTitle')?.focus({ preventScroll: true })
        return
      }
      setId(to)
      const heading = document.getElementById('labPickTitle')
      heading?.scrollIntoView({ block: 'start' })
      heading?.focus({ preventScroll: true })
    }
    follow()
    addEventListener('hashchange', follow)
    return () => removeEventListener('hashchange', follow)
  }, [])
  useEffect(() => {
    setT(end)
    setPlaying(false)
  }, [end])
  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    const step = (now: number) => {
      // One second of wall time replays one minute of scenario time.
      setT((x) => {
        const next = x + (now - last) * 60
        if (next >= end) {
          setPlaying(false)
          return end
        }
        return next
      })
      last = now
      raf.current = requestAnimationFrame(step)
    }
    raf.current = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf.current)
  }, [playing, end])

  const outcomes = run.outcomes.filter((o) => o.status !== 'not-eligible')
  const events = run.timeline.filter((e) => e.at <= t && (show === 'all' || !e.condition || e.condition === show))
  const exportRun = () => {
    const data = {
      provenance: scenario.provenance,
      fixtureVersion,
      scenario,
      outcomes: run.outcomes,
      falseAlerts: run.falseAlerts,
      timeline: run.timeline,
      votesAccepted: run.votesAccepted,
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${scenario.id}.json`
    a.click()
    URL.revokeObjectURL(url)
  }
  const L = locked as typeof locked
  const pd = L.pairedDifferences
  const S = Object.fromEntries(L.summary.map((s) => [s.condition, s]))

  return (
    <div className="page relayLab">
      <CrossingCheck />
      <header className="labHead">
        <h2>Did the warning arrive before the braking point?</h2>
        <p className="labBadge">Synthetic replay · not real riders or phones</p>
        <p className="hint">
          Each scenario has a hidden truth: where the hazard is and how the riders move. Four
          conditions see the same reports, clocks and GPS noise. Riders never react to warnings,
          so this measures warning timing, not crashes avoided.
        </p>
      </header>

      <section className="card">
        <h2 id="labPickTitle" tabIndex={-1}>
          Pick a scenario
        </h2>
        <label className="labPick">
          <span>Scenario</span>
          <select value={id} onChange={(e) => setId(e.target.value)}>
            {presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </label>
        <p>{scenario.story}</p>
        <p className="hint">{scenario.provenance}</p>
      </section>

      <section className="card" aria-labelledby="labOutcome">
        <h2 id="labOutcome">What each rider saw</h2>
        <div className="tableWrap">
          <table className="labTable">
            <caption className="sr">Outcome per condition, rider and hazard</caption>
            <thead>
              <tr>
                <th scope="col">Condition</th>
                <th scope="col">Rider · hazard</th>
                <th scope="col">Result</th>
                <th scope="col">Lead</th>
              </tr>
            </thead>
            <tbody>
              {outcomes.map((o) => (
                <tr key={`${o.condition}-${o.encounter.rider}-${o.encounter.hazard}`} data-status={o.status}>
                  <th scope="row">
                    {o.condition} · {conditionNames[o.condition]}
                  </th>
                  <td>
                    {o.encounter.rider} · {o.encounter.kind}
                  </td>
                  <td>
                    <span className="labStatus">{statusText[o.status]}</span>
                    {o.uncertainS > 0 ? <small> · direction unsure {Math.round(o.uncertainS)} s</small> : null}
                  </td>
                  <td>{o.leadS === null ? '—' : `${o.leadS} s`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="hint">
          Votes the server kept: {run.votesAccepted.C} with ordinary delivery, {run.votesAccepted.D}{' '}
          with forwarding ({run.deliveries.D.length} deliveries; a repeat of one observation counts once).
          {run.falseAlerts.length
            ? ` Wrong alerts: ${run.falseAlerts.map((f) => `${f.condition} ${f.kind} (${f.rider})`).join(', ')}.`
            : ' No wrong alerts.'}
        </p>
      </section>

      <section className="card" aria-labelledby="labTimeline">
        <h2 id="labTimeline">Timeline</h2>
        <div className="labControls">
          <button
            type="button"
            className="btn"
            onClick={() => {
              if (t >= end) setT(0)
              setPlaying((p) => !p)
            }}
          >
            {playing ? <Pause /> : <Play />} {playing ? 'Pause' : 'Replay'}
          </button>
          <button type="button" className="btn" onClick={() => { setPlaying(false); setT(0) }}>
            <RotateCcw /> Reset
          </button>
          <button type="button" className="btn" onClick={exportRun}>
            <Download /> Export JSON
          </button>
          <span className="labClock" aria-live="off">
            {clock(t)} / {clock(end)}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={end}
          step={1000}
          value={Math.min(t, end)}
          onChange={(e) => { setPlaying(false); setT(Number(e.target.value)) }}
          aria-label="Scenario time"
          className="labRange"
        />
        <fieldset className="seg labFilter">
          <legend className="sr">Show events for</legend>
          {(['all', ...conditions] as const).map((c) => (
            <button key={c} type="button" aria-pressed={show === c} onClick={() => setShow(c)}>
              {c === 'all' ? 'All' : c}
            </button>
          ))}
        </fieldset>
        <ol className="labEvents">
          {events.map((e, i) => (
            <li key={`${e.at}-${i}`}>
              <time>{clock(e.at)}</time>
              <b>{e.condition ?? ''}</b>
              <span>{e.label}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="card" aria-labelledby="labLocked">
        <h2 id="labLocked">Locked batch: {L.scenarios.toLocaleString('en-IN')} synthetic scenarios</h2>
        <p className="hint">
          Seeds {L.seeds[0]}–{L.seeds[L.seeds.length - 1]}, rules declared before the run in
          docs/Effectiveness-Protocol.md. Denominator: encounters where a real hazard lay ahead of
          a rider. Participation and GPS ranges are assumptions, not NH 16 measurements.
        </p>
        <div className="tableWrap">
          <table className="labTable">
            <thead>
              <tr>
                <th scope="col">Condition</th>
                <th scope="col">Timely / eligible</th>
                <th scope="col">Median lead</th>
                <th scope="col">Wrong alerts</th>
              </tr>
            </thead>
            <tbody>
              {L.summary.map((s) => (
                <tr key={s.condition}>
                  <th scope="row">
                    {s.condition} · {conditionNames[s.condition as Condition]}
                  </th>
                  <td>
                    {s.timely} / {s.eligible} ({s.timelyPer100}%)
                  </td>
                  <td>{s.medianLeadS === null ? '—' : `${s.medianLeadS} s`}</td>
                  <td>
                    {s.falseAlerts} ({s.falsePer100} per 100)
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="labFindings">
          <li>
            Forwarding vs ordinary delivery: +{pd.timelyDminusC.estimate} points timely (95%
            interval {pd.timelyDminusC.low} to {pd.timelyDminusC.high}), wrong alerts{' '}
            {pd.falseDminusC.estimate >= 0 ? '+' : ''}
            {pd.falseDminusC.estimate} points.
          </li>
          <li>
            Direction-aware vs simple proximity: wrong alerts {pd.falseCminusB.estimate} points
            (interval {pd.falseCminusB.low} to {pd.falseCminusB.high}); timely{' '}
            {pd.timelyCminusB.estimate >= 0 ? '+' : ''}
            {pd.timelyCminusB.estimate} points.
          </li>
          <li>
            Most encounters get no warning in any condition ({S.D.missed} of {S.D.eligible} even
            with forwarding): three distinct reports rarely exist in time. Sparse participation is
            the limiting factor, not the algorithm.
          </li>
        </ul>
        <p className="hint">
          Reproduce: <code>{L.command}</code>
        </p>
      </section>

      <section className="card" aria-labelledby="labGroup">
        <h2 id="labGroup">Grouping reports into one spot</h2>
        <p className="hint">
          Three reports of one pothole, placed so the true spot sits a few metres from a 50 m
          segment edge; and two potholes a set distance apart. Synthetic placements.
        </p>
        <div className="tableWrap">
          <table className="labTable">
            <thead>
              <tr>
                <th scope="col">Method</th>
                <th scope="col">Confirmed, 5 m from an edge</th>
                <th scope="col">Two potholes 15 m apart kept separate</th>
                <th scope="col">Adverse cases passed</th>
              </tr>
            </thead>
            <tbody>
              {corro.methods.map((m) => {
                const b = m.boundary.find((x) => x.offsetM === 5)
                const p = m.pairs.find((x) => x.gapM === 15)
                return (
                  <tr key={m.method}>
                    <th scope="row">{methodNames[m.method] ?? m.method}</th>
                    <td>
                      {b?.confirmed} / {b?.placements}
                    </td>
                    <td>
                      {p?.correct} / {p?.hazards}
                    </td>
                    <td>
                      {m.adverse.filter((a) => a.pass).length} / {m.adverse.length}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="hint">
          The live relay still uses fixed 50 m segments. Bounded-span grouping is implemented and
          tested in src/cluster.ts but is not switched on: changing the live rule needs a server
          migration and a field check first.
        </p>
      </section>
    </div>
  )
}

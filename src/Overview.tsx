import { type PointerEvent, useEffect, useRef, useState } from 'react'
import { advise, forecast, type Hazard, type Ride, safeSpeed, stopping } from './engine.ts'
import { centres, lengthM, match, position, road, sector, units } from './route.ts'

const repo = 'https://github.com/vsrupeshkumar/road-safety-hackathon'
const doc = (name: string) => `${repo}/blob/main/docs/${name}`

const xs = road.map((p) => p[0])
const ys = road.map((p) => p[1])
const pad = 300
const box = {
  x: Math.min(...xs) - pad,
  y: Math.min(...ys) - pad,
  w: Math.max(...xs) - Math.min(...xs) + pad * 2,
  h: Math.max(...ys) - Math.min(...ys) + pad * 2,
}
const line = road.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ')

// The road is drawn as a dot-matrix line: round caps on a zero-length dash.
function Corridor({ r, spots }: { r: Ride; spots: Hazard[] }) {
  const rider = position(r.m).point
  const still =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  return (
    <svg
      className="ovMap"
      viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
      role="img"
      aria-label={`NH 16 from Baramunda to Vani Vihar with ${spots.length} reported hazards and one rider`}
    >
      <path d={line} className="ovDotsWide" />
      <path d={line} className="ovDots" />
      {spots.map((h) => {
        const [x, y] = position(h.m).point
        return (
          <g key={h.key} transform={`translate(${x} ${y})`} data-confirmed={h.confirmed}>
            <rect x={-200} y={-200} width={400} height={400} className="ovPin" />
            <title>{`${h.kind}, ${h.count} rider${h.count === 1 ? '' : 's'}`}</title>
          </g>
        )
      })}
      {!still &&
        [0, 4.5, 9].map((begin) => (
          <circle key={begin} r={150} className="ovGhost2">
            <animateMotion dur="14s" begin={`-${begin}s`} repeatCount="indefinite" path={line} />
          </circle>
        ))}
      <g transform={`translate(${rider[0]} ${rider[1]})`}>
        <circle r={430} className="ovRiderRing" />
        <circle r={200} className="ovRider" />
      </g>
    </svg>
  )
}

function adviceText(a: ReturnType<typeof advise>) {
  switch (a.kind) {
    case 'clear':
      return { head: 'No confirmed hazard ahead', body: 'Keep to the posted limit.' }
    case 'stopped':
      return {
        head: 'Stopped',
        body: `The next hazard is ${a.gap.toLocaleString('en-IN')} m ahead.`,
      }
    case 'continue':
      return { head: 'Hold this speed', body: `You would stop ${a.reserve} m short of the hazard.` }
    case 'slow':
      return {
        head: `Slow to ${a.to} km/h`,
        body: `At this speed you would stop ${a.shortfall} m past the hazard.`,
      }
  }
}

function Calculator({ wet }: { wet: boolean }) {
  const [speed, setSpeed] = useState(48)
  const [gap, setGap] = useState(90)
  const [rain, setRain] = useState(wet)
  const need = stopping(speed, rain)
  const safe = safeSpeed(rain, gap)
  const fits = need <= Math.floor(gap)
  return (
    <form className="ovCalc" onSubmit={(e) => e.preventDefault()}>
      <label>
        <span>Speed</span>
        <output>{speed} km/h</output>
        <input
          type="range"
          min={10}
          max={80}
          value={speed}
          onChange={(e) => setSpeed(Number(e.target.value))}
        />
      </label>
      <label>
        <span>Distance to hazard</span>
        <output>{gap} m</output>
        <input
          type="range"
          min={10}
          max={300}
          step={5}
          value={gap}
          onChange={(e) => setGap(Number(e.target.value))}
        />
      </label>
      <fieldset>
        <legend>Road</legend>
        <button type="button" aria-pressed={!rain} onClick={() => setRain(false)}>
          Dry
        </button>
        <button type="button" aria-pressed={rain} onClick={() => setRain(true)}>
          Wet
        </button>
      </fieldset>
      <p className="ovVerdict" data-fits={fits} role="status">
        <b>{need} m</b> to stop.{' '}
        {fits
          ? `That fits inside ${gap} m with ${Math.floor(gap) - need} m to spare.`
          : `That is ${need - Math.floor(gap)} m too long. ${
              safe > 0 ? `The highest speed that fits is ${safe} km/h.` : 'No speed fits this gap.'
            }`}
      </p>
    </form>
  )
}

// Counts up once when it scrolls into view; the final text is always the source value.
function CountUp({ value }: { value: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [shown, setShown] = useState(value)
  useEffect(() => {
    const el = ref.current
    const m = value.match(/^([\d.]+)(.*)$/)
    if (!el || !m || matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window))
      return
    const target = Number(m[1])
    const places = (m[1].split('.')[1] ?? '').length
    let raf = 0
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return
        io.disconnect()
        const start = performance.now()
        const tick = (t: number) => {
          const k = Math.min(1, (t - start) / 1100)
          const eased = 1 - (1 - k) ** 3
          setShown(k < 1 ? `${(target * eased).toFixed(places)}${m[2]}` : value)
          if (k < 1) raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)
      },
      { threshold: 0.6 },
    )
    io.observe(el)
    return () => {
      io.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [value])
  return <span ref={ref}>{shown}</span>
}

// The light follows the pointer across the hero.
function spotlight(e: PointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect()
  e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`)
  e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`)
}

// What the project stands on, scrolling past like a gantry sign.
const builtOn = [
  'MoRTH Road Accidents in India 2024',
  'OpenStreetMap',
  'Open-Meteo',
  'Service worker offline pack',
  'RR1 signed handoff codes',
  'SQLite relay',
  'Theil–Sen direction',
  'React 19',
  '1,200 locked synthetic scenarios',
  '185 unit tests',
]
function Marquee() {
  const row = builtOn.map((t) => <span key={t}>{t}</span>)
  return (
    <section className="ovMarquee" aria-label="Built on">
      <p>Built on</p>
      <div className="ovTrack">
        <div>{row}</div>
        <div aria-hidden="true">{row}</div>
      </div>
    </section>
  )
}

// Sections below the fold slide in once as the reader reaches them.
function useReveal() {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es)
          if (e.isIntersecting) {
            e.target.classList.add('rr-in')
            io.unobserve(e.target)
          }
      },
      { rootMargin: '0px 0px -10% 0px' },
    )
    for (const b of document.querySelectorAll<HTMLElement>('.ovBlock')) {
      if (b.getBoundingClientRect().top > innerHeight) {
        b.classList.add('rr-wait')
        io.observe(b)
      }
    }
    return () => io.disconnect()
  }, [])
}

const stats = [
  ['46.2%', 'of 2024 road deaths were two-wheeler occupants'],
  ['20.6%', 'were pedestrians'],
  ['66.1%', 'of those who died were aged 18 to 45'],
  ['36.3', 'deaths per 100 crashes in 2024, up from 21.6 in 2005'],
]

const stack = [
  ['Interface', 'React 19, TypeScript, Vite'],
  ['Decision engine', 'Pure TypeScript, on the phone'],
  ['Relay', 'Node.js 22, SQLite'],
  ['Offline', 'Service worker, QR, SMS text'],
  ['Map and weather', 'OpenStreetMap, Open-Meteo'],
  ['Checks', 'Playwright, Node tests, Biome'],
]

const ago = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60000))
  return m < 1 ? 'just now' : `${m} min ago`
}

export function Overview({
  r,
  spots,
  now,
  offline,
  dark,
  theme,
  open,
}: {
  r: Ride
  spots: Hazard[]
  now: number
  offline: boolean
  dark: boolean
  theme: () => void
  open: (page: number) => void
}) {
  const { ahead, margin } = forecast(r, now)
  const next = ahead[0]
  const gap = next ? next.m - r.m : null
  const advice = adviceText(advise(r.speed, r.wet, gap))
  const confirmed = spots.filter((h) => h.confirmed).length
  const unit = match(r.m, units)
  const centre = match(r.m, centres, 2)
  const minutes = (eta: number) => `${Math.max(1, Math.round(eta))} min`
  const ladder = [...spots].sort((a, b) => a.m - b.m).slice(0, 6)
  useReveal()
  return (
    <div className="ov">
      <header className="ovBar">
        <a className="ovBrand" href="#overview">
          <img src="./mark.svg" alt="" />
          RoadRelay
        </a>
        <nav aria-label="Sections">
          <a href="#problem">Problem</a>
          <a href="#how">How it works</a>
          <a href="#live">Live status</a>
          <a href="#evidence">Evidence</a>
          <a href="#lab">Relay lab</a>
          <a href="#architecture">Architecture</a>
          <a href="#limits">Limits</a>
          <a href="#preride">Before you ride</a>
          <a href="#notices">Notices</a>
          <a href="#account">Account</a>
        </nav>
        <div className="ovTools">
          <button type="button" className="ovGhost" onClick={theme}>
            {dark ? 'Day' : 'Night'}
          </button>
          <button type="button" className="ovOpen" onClick={() => open(0)}>
            Open demo
          </button>
        </div>
      </header>

      <main>
        <section className="ovHero" onPointerMove={spotlight}>
          <div className="ovHeroText">
            <p className="ovMono">
              Road Safety Hackathon 2027 · Theme 2 · Two-wheeler riders and pedestrians
            </p>
            <h1>
              A pothole reported once <em>is a warning given to every rider behind.</em>
            </h1>
            <p className="ovSerif">
              Three riders confirm it. The next rider is told how far they need to stop. A phone
              without signal keeps its warnings and hands its report on when it, or a nearby phone,
              has data again.
            </p>
            <div className="ovActions">
              <a className="ovOpen big" href="#lab=crossing">
                Test a blind crossing
              </a>
              <button type="button" className="ovGhost" onClick={() => open(0)}>
                Open the demo
              </button>
              <button type="button" className="ovGhost" onClick={() => open(3)}>
                Join a live group
              </button>
              <a className="ovGhost" href="#lab">
                Did the warning arrive in time?
              </a>
              <a className="ovGhost" href={repo} target="_blank" rel="noreferrer">
                Code on GitHub
              </a>
            </div>
          </div>
          <aside className="ovPanel" aria-label="Live corridor">
            <div className="ovPanelHead ovMono">
              <span className="ovLive">
                <i aria-hidden="true" />
                NH 16 · {sector(r.m)}
              </span>
              <span className="ovTag">Simulation</span>
            </div>
            <Corridor r={r} spots={spots} />
            <dl className="ovFacts">
              <div>
                <dt>Confirmed</dt>
                <dd>{confirmed}</dd>
              </div>
              <div>
                <dt>Next hazard</dt>
                <dd>{gap === null ? 'None' : `${Math.floor(gap).toLocaleString('en-IN')} m`}</dd>
              </div>
              <div>
                <dt>Margin</dt>
                <dd>{margin === null ? 'n/a' : `${margin} m`}</dd>
              </div>
            </dl>
          </aside>
        </section>

        <Marquee />

        <section id="problem" className="ovBlock red">
          <h2>The riders most at risk find a hazard by hitting it.</h2>
          <ul className="ovStats">
            {stats.map(([v, t]) => (
              <li key={v}>
                <strong>
                  <CountUp value={v} />
                </strong>
                <span>{t}</span>
              </li>
            ))}
          </ul>
          <p className="ovMono small">Source: Road Safety Hackathon 2027 brief, 2024 data.</p>
        </section>

        <section id="how" className="ovBlock">
          <h2>Three stages. Each one runs in the demo.</h2>
          <ol className="ovTimeline">
            <li>
              <h3>Report and corroborate</h3>
              <p>
                A parked rider reports a hazard, offline if needed. It moves by QR, SMS or the group
                relay. Three distinct riders within 50 m and 15 minutes confirm it. A phone that
                reconnects counts once.
              </p>
              <button type="button" className="ovLink" onClick={() => open(1)}>
                Open the hazard desk
              </button>
            </li>
            <li>
              <h3>Warn with a stopping forecast</h3>
              <p>
                For each confirmed hazard ahead, the phone compares your stopping distance, dry or
                wet, with the gap. It then names the smallest speed change that keeps a margin.
              </p>
              <button type="button" className="ovLink" onClick={() => open(0)}>
                See the forecast
              </button>
            </li>
            <li>
              <h3>Verify, then hand off</h3>
              <p>
                A possible fall needs a moving start, a stop, and a 3 g impact or a hard speed drop.
                The rider then has 12 seconds to reply. With no reply, the app queues a hand-off
                that ranks free units and trauma centres.
              </p>
              <button type="button" className="ovLink" onClick={() => open(2)}>
                Review the event log
              </button>
            </li>
          </ol>
        </section>

        <section id="live" className="ovBlock yellow">
          <h2>What the engine says right now.</h2>
          <div className="ovGrid3">
            <article>
              <h3 className="ovMono">Safest action</h3>
              <p className="ovBig">{advice.head}</p>
              <p>{advice.body}</p>
              <p className="ovMono small">
                {r.speed} km/h · {r.wet ? 'wet' : 'dry'} road
              </p>
            </article>
            <article>
              <h3 className="ovMono">If a check goes unanswered</h3>
              <p className="ovBig">
                {unit ? `${unit.name}, ${minutes(unit.eta)}` : 'No unit free'}
              </p>
              <p>
                {centre
                  ? `Trauma centre ${centre.name}, ${minutes(centre.eta)}.`
                  : 'No centre free.'}
              </p>
              <p className="ovMono small">Fictional units · straight line × 1.4 at 30 km/h</p>
            </article>
            <article>
              <h3 className="ovMono">Connectivity</h3>
              <p className="ovBig">{offline ? 'Offline' : 'Online'}</p>
              <p>
                {offline
                  ? 'Reports queue on this phone and can move by QR or SMS.'
                  : 'Reports reach the relay and are counted once.'}
              </p>
              <p className="ovMono small">Corridor {(lengthM / 1000).toFixed(1)} km</p>
            </article>
          </div>
        </section>

        <section className="ovBlock">
          <h2>Try the stopping distance yourself.</h2>
          <p className="ovBody">
            The same function drives the warnings. It assumes a 1.5 second reaction and a braking
            rate of 4.5 m/s² dry or 2.6 m/s² wet. It is a teaching model, not a measured brake test.
          </p>
          <Calculator wet={r.wet} />
        </section>

        <section className="ovBlock">
          <h2>How sure is the group about each hazard?</h2>
          {ladder.length === 0 ? (
            <p className="ovBody">No hazards are reported right now.</p>
          ) : (
            <ul className="ovLadder">
              {ladder.map((h) => (
                <li key={h.key} data-confirmed={h.confirmed}>
                  <span className="ovKind">{h.kind}</span>
                  <span
                    className="ovCells"
                    role="img"
                    aria-label={`${Math.min(h.count, 3)} of 3 riders needed`}
                  >
                    {[0, 1, 2].map((i) => (
                      <i key={i} data-on={i < h.count} />
                    ))}
                  </span>
                  <span>
                    {h.count} rider{h.count === 1 ? '' : 's'}
                  </span>
                  <span className="ovMono small">
                    {h.confirmed ? 'Confirmed' : 'Waiting'} · last {ago(now - h.last)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="ovMono small">
            A confirmed warning expires 60 minutes after its last corroboration.
          </p>
        </section>

        <section id="evidence" className="ovBlock">
          <h2>How well the direction logic holds up.</h2>
          <p className="ovBody">
            A warning that points the wrong way is worse than none. These results use simulated
            hazards on simulated and public GPS tracks. They are not crash outcomes.
          </p>
          <table className="ovTable">
            <caption className="ovMono small">Direction logic</caption>
            <thead>
              <tr>
                <th scope="col">Test</th>
                <th scope="col">Accuracy</th>
                <th scope="col">Recall</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">144,000 simulated decisions</th>
                <td>99.11%</td>
                <td>98.05%</td>
              </tr>
              <tr>
                <th scope="row">Public Bhubaneswar tracks, 10 m accuracy assumed</th>
                <td>96.53%</td>
                <td>96.05%</td>
              </tr>
              <tr>
                <th scope="row">Same tracks, seven-second signal gap</th>
                <td>95.92%</td>
                <td>96.59%</td>
              </tr>
              <tr>
                <th scope="row">Additional recorded batch</th>
                <td>94.06%</td>
                <td>94.03%</td>
              </tr>
            </tbody>
          </table>
          <p className="ovMono small">
            All seven U-turn windows still pointed the wrong way at the exact boundary.{' '}
            <a href={doc('Validation.md')} target="_blank" rel="noreferrer">
              Full results
            </a>
          </p>
        </section>

        <section id="architecture" className="ovBlock blue">
          <h2>The phone decides. The relay only counts.</h2>
          <div className="ovFlow">
            <div>
              <h3>Rider phone</h3>
              <p>GPS, direction estimator, braking forecast, 12-second check, offline queue.</p>
            </div>
            <div>
              <h3>Transfer</h3>
              <p>HTTPS online. QR or SMS text offline.</p>
            </div>
            <div>
              <h3>Group relay</h3>
              <p>Hashed room and pseudonym. One vote each. 15-minute expiry. SQLite.</p>
            </div>
            <div>
              <h3>Riders behind</h3>
              <p>Confirmed hazards within 500 m ahead, in direction of travel.</p>
            </div>
          </div>
          <ul className="ovStack">
            {stack.map(([k, v]) => (
              <li key={k}>
                <b>{k}</b>
                <span>{v}</span>
              </li>
            ))}
          </ul>
        </section>

        <section id="limits" className="ovBlock">
          <h2>What was hard, and what it does not do.</h2>
          <div className="ovCols">
            <div>
              <h3>Hard parts</h3>
              <p>
                Direction. A hazard behind you must not warn you, and GPS noise flips direction at
                low speed. The estimator uses only past fixes, restores warnings after a short
                outage and needs new evidence to accept contradictory fixes.
              </p>
              <p>
                Duplicates. A reconnecting phone must not count twice, so votes are keyed by group
                pseudonym and segment, and retries are idempotent.
              </p>
            </div>
            <div>
              <h3>Not done</h3>
              <ul>
                <li>No physical-device or closed-course testing.</li>
                <li>Crash and tyre signals are scripted. Live ride uses GPS only.</li>
                <li>The invite link is the only credential. There is no per-member sign-in.</li>
                <li>No emergency, bed or dispatch feed is connected.</li>
                <li>No effect on crashes or deaths has been measured.</li>
              </ul>
            </div>
          </div>
          <div className="ovActions">
            <a className="ovOpen" href={doc('Deployment.md')} target="_blank" rel="noreferrer">
              Deployment plan
            </a>
            <a className="ovGhost" href={doc('Verification.md')} target="_blank" rel="noreferrer">
              Engineering report
            </a>
          </div>
        </section>
      </main>

      <footer className="ovFoot">
        <p>
          Simulation. No emergency service is connected. In a real emergency in India, call 112.
          Never use the app while riding.
        </p>
        <p>
          Map data © OpenStreetMap contributors. The three-part idea (confirm, forecast, verify) was
          inspired by the Configure 2026 projects Golden Hour, HazardMesh and TripGuard. None of
          their code or results is used here.
        </p>
      </footer>
    </div>
  )
}

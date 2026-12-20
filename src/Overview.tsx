import { ArrowRight, Code2, Moon, ShieldCheck, Sun } from 'lucide-react'
import { advise, forecast, type Hazard, type Ride } from './engine.ts'
import { centres, hazardDistance, lengthM, match, position, road, sector, units } from './route.ts'

const repo = 'https://github.com/vsrupeshkumar/road-safety-hackathon'
const doc = (name: string) => `${repo}/blob/main/docs/${name}`

const xs = road.map((p) => p[0])
const ys = road.map((p) => p[1])
const pad = 260
const box = {
  x: Math.min(...xs) - pad,
  y: Math.min(...ys) - pad,
  w: Math.max(...xs) - Math.min(...xs) + pad * 2,
  h: Math.max(...ys) - Math.min(...ys) + pad * 2,
}
const line = road.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ')

function Corridor({ r, spots }: { r: Ride; spots: Hazard[] }) {
  const rider = position(r.m).point
  return (
    <svg
      className="ovMap"
      viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
      role="img"
      aria-label={`NH 16 corridor from Baramunda to Vani Vihar with ${spots.length} reported hazards`}
    >
      <path d={line} className="ovRoadCasing" />
      <path d={line} className="ovRoad" />
      {spots.map((h) => {
        const [x, y] = position(h.m).point
        return (
          <g key={h.key} transform={`translate(${x} ${y})`} data-confirmed={h.confirmed}>
            <circle r={h.confirmed ? 230 : 170} className="ovPin" />
            <title>{`${h.kind}, ${h.count} rider${h.count === 1 ? '' : 's'}${h.confirmed ? ', confirmed' : ', unconfirmed'}`}</title>
          </g>
        )
      })}
      <g transform={`translate(${rider[0]} ${rider[1]})`}>
        <circle r={420} className="ovRiderHalo" />
        <circle r={190} className="ovRider" />
      </g>
    </svg>
  )
}

function adviceText(a: ReturnType<typeof advise>) {
  switch (a.kind) {
    case 'clear':
      return { head: 'No confirmed hazard ahead', body: 'Keep to the posted limit.' }
    case 'stopped':
      return { head: 'Stopped', body: `Next hazard is ${a.gap.toLocaleString('en-IN')} m ahead.` }
    case 'continue':
      return {
        head: 'Continue at this speed',
        body: `You can stop ${a.reserve} m before the hazard.`,
      }
    case 'slow':
      return {
        head: `Slow to ${a.to} km/h`,
        body: `At this speed you would stop ${a.shortfall} m past the hazard.`,
      }
  }
}

const stats = [
  { v: '46.2%', t: 'of 2024 road deaths were two-wheeler occupants' },
  { v: '20.6%', t: 'were pedestrians' },
  { v: '66.1%', t: 'of those who died were aged 18 to 45' },
  { v: '36.3', t: 'deaths per 100 crashes in 2024, up from 21.6 in 2005' },
]

const stack = [
  ['Interface', 'React 19, TypeScript, Vite'],
  ['Decision engine', 'Pure TypeScript, runs on the phone'],
  ['Relay', 'Node.js 22, SQLite (node:sqlite)'],
  ['Offline', 'Service worker, local storage, QR and SMS transfer'],
  ['Map and weather', 'OpenStreetMap via OpenFreeMap, Open-Meteo'],
  ['Quality', 'Playwright, Node test runner, Biome'],
]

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
  return (
    <div className="ov">
      <header className="ovBar">
        <div className="ovWrap ovBarIn">
          <a className="ovBrand" href="#overview">
            <img src="./mark.svg" alt="" />
            RoadRelay
          </a>
          <nav aria-label="Sections">
            <a href="#problem">Problem</a>
            <a href="#how">How it works</a>
            <a href="#live">Live status</a>
            <a href="#evidence">Evidence</a>
            <a href="#architecture">Architecture</a>
            <a href="#limits">Limits</a>
          </nav>
          <div className="ovTools">
            <button
              type="button"
              className="ovIcon"
              aria-label={dark ? 'Day mode' : 'Night mode'}
              onClick={theme}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <button type="button" className="ovBtn ovBtnInk" onClick={() => open(0)}>
              Open live demo
            </button>
          </div>
        </div>
      </header>

      <main>
        <section className="ovHero ovWrap">
          <div className="ovHeroText">
            <p className="ovKicker">
              Road Safety Hackathon 2027 · Theme 2 · Two-wheeler riders and pedestrians
            </p>
            <h1>
              One rider reports a pothole. The next rider on NH 16 is warned, even with no signal.
            </h1>
            <p className="ovLead">
              RoadRelay confirms a hazard once three riders report it, warns the riders heading
              toward it with a stopping-distance forecast, and runs a 12-second rider check before
              any response hand-off. Pilot corridor: NH 16, Baramunda to Vani Vihar, Bhubaneswar.
            </p>
            <div className="ovActions">
              <button type="button" className="ovBtn ovBtnSignal" onClick={() => open(0)}>
                Open live demo <ArrowRight />
              </button>
              <button type="button" className="ovBtn" onClick={() => open(3)}>
                Join a live group
              </button>
              <a className="ovBtn" href={repo} target="_blank" rel="noreferrer">
                <Code2 /> View on GitHub
              </a>
            </div>
          </div>
          <aside className="ovCard" aria-label="Live corridor">
            <div className="ovCardHead">
              <b>NH 16 · {sector(r.m)}</b>
              <span className="ovTag">Simulation</span>
            </div>
            <Corridor r={r} spots={spots} />
            <dl className="ovFacts">
              <div>
                <dt>Confirmed hazards</dt>
                <dd>{confirmed}</dd>
              </div>
              <div>
                <dt>Next hazard</dt>
                <dd>{gap === null ? 'None' : hazardDistance(gap)}</dd>
              </div>
              <div>
                <dt>Stopping margin</dt>
                <dd>{margin === null ? 'n/a' : `${margin} m`}</dd>
              </div>
            </dl>
          </aside>
        </section>

        <section id="problem" className="ovSection ovWrap">
          <h2>The people most at risk learn about a hazard by hitting it</h2>
          <p className="ovBody">
            Two-wheeler riders and pedestrians were more than two thirds of road deaths in 2024. A
            rider who reports a pothole has no way to warn the next rider, and a rider who falls
            alone may lose minutes before anyone responds. Reports also stop where mobile data
            stops.
          </p>
          <ul className="ovStats">
            {stats.map((s) => (
              <li key={s.v}>
                <strong>{s.v}</strong>
                <span>{s.t}</span>
              </li>
            ))}
          </ul>
          <p className="ovNote">Figures: Road Safety Hackathon 2027 brief, 2024 data.</p>
        </section>

        <section id="how" className="ovSection ovWrap">
          <h2>Three stages, each checkable on this page</h2>
          <ol className="ovSteps">
            <li>
              <h3>Report and corroborate</h3>
              <p>
                A rider reports a hazard from a parked phone, offline if needed. The report travels
                by QR, SMS or the group relay. Three distinct riders within 50 m and 15 minutes
                confirm it. One original vote is kept even when a phone reconnects.
              </p>
              <button type="button" className="ovLink" onClick={() => open(1)}>
                Open the hazard desk <ArrowRight />
              </button>
            </li>
            <li>
              <h3>Warn with a forecast</h3>
              <p>
                For each confirmed hazard ahead, the phone compares your stopping distance on dry or
                wet road with the gap. It then recommends the smallest change that keeps a safe
                margin, instead of a generic alert.
              </p>
              <button type="button" className="ovLink" onClick={() => open(0)}>
                See the forecast <ArrowRight />
              </button>
            </li>
            <li>
              <h3>Verify, then hand off</h3>
              <p>
                A possible fall needs a moving start, a stop and a 3 g impact or a hard speed drop.
                The rider then has 12 seconds to reply. With no reply, the app queues a hand-off
                that ranks available units and trauma centres.
              </p>
              <button type="button" className="ovLink" onClick={() => open(2)}>
                Review the event log <ArrowRight />
              </button>
            </li>
          </ol>
        </section>

        <section id="live" className="ovSection ovWrap">
          <h2>What the engine says right now</h2>
          <p className="ovBody">
            These values come from the same engine as the ride monitor. Press play on the demo and
            they change.
          </p>
          <div className="ovLive">
            <article>
              <h3>Safest action</h3>
              <p className="ovBig">{advice.head}</p>
              <p>{advice.body}</p>
              <p className="ovNote">
                {r.speed} km/h on a {r.wet ? 'wet' : 'dry'} road
              </p>
            </article>
            <article>
              <h3>Nearest response, if a check went unanswered</h3>
              <p className="ovBig">
                {unit ? `${unit.name}, ${minutes(unit.eta)}` : 'No unit free'}
              </p>
              <p>
                {centre
                  ? `Trauma centre: ${centre.name}, ${minutes(centre.eta)}.`
                  : 'No trauma centre free.'}
              </p>
              <p className="ovNote">Fictional units. Straight-line distance × 1.4 at 30 km/h.</p>
            </article>
            <article>
              <h3>Connectivity</h3>
              <p className="ovBig">{offline ? 'Working offline' : 'Online'}</p>
              <p>
                {offline
                  ? 'Reports queue on this phone and can move by QR or SMS.'
                  : 'Reports reach the group relay and are counted once.'}
              </p>
              <p className="ovNote">Corridor length {(lengthM / 1000).toFixed(1)} km</p>
            </article>
          </div>
        </section>

        <section id="evidence" className="ovSection ovWrap">
          <h2>How well the direction logic holds up</h2>
          <p className="ovBody">
            The warning only helps if it points the right way. These results come from simulated
            hazards on simulated and recorded GPS tracks, not from crashes.
          </p>
          <table className="ovTable">
            <caption className="ovNote">Direction logic, simulated and recorded tracks</caption>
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
                <th scope="row">Public Bhubaneswar GPS tracks, 10 m accuracy assumed</th>
                <td>96.53%</td>
                <td>96.05%</td>
              </tr>
              <tr>
                <th scope="row">Same tracks with a seven-second signal gap</th>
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
          <p className="ovNote">
            All seven U-turn windows still pointed the wrong way at the exact boundary.{' '}
            <a href={doc('Validation.md')} target="_blank" rel="noreferrer">
              Read the full results and limits
            </a>
            .
          </p>
        </section>

        <section id="architecture" className="ovSection ovWrap">
          <h2>Architecture</h2>
          <p className="ovBody">
            The decision logic runs on the phone, so a warning never waits for a server. The relay
            only counts reports.
          </p>
          <div className="ovFlow">
            <div>
              <h3>Rider phone</h3>
              <p>GPS, direction estimator, braking forecast, 12-second check, offline queue</p>
            </div>
            <span aria-hidden="true">→</span>
            <div>
              <h3>Transfer</h3>
              <p>HTTPS when online. Signed QR or SMS text when offline</p>
            </div>
            <span aria-hidden="true">→</span>
            <div>
              <h3>Group relay</h3>
              <p>Hashed room and pseudonym, one vote each, 15-minute expiry, SQLite</p>
            </div>
            <span aria-hidden="true">→</span>
            <div>
              <h3>Other riders</h3>
              <p>Confirmed hazards within 500 m ahead, ordered by direction of travel</p>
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

        <section id="limits" className="ovSection ovWrap">
          <h2>Challenges and limits</h2>
          <div className="ovCols">
            <div>
              <h3>What was hard</h3>
              <p>
                Direction. A hazard behind you must not warn you, and GPS noise flips direction at
                low speed. We rebuilt the estimator to use only past fixes, restore warnings after a
                short outage, and require new evidence for contradictory fixes.
              </p>
              <p>
                Duplicates. A phone that reconnects must not count twice, so votes are keyed by
                group pseudonym and segment, and retries are idempotent.
              </p>
            </div>
            <div>
              <h3>What it does not do</h3>
              <ul>
                <li>No physical-device or closed-course testing yet.</li>
                <li>Crash and tyre signals are scripted. The phone view uses GPS only.</li>
                <li>The invite link is the only credential. There is no per-member sign-in.</li>
                <li>No emergency service, bed or dispatch feed is connected.</li>
                <li>No effect on crashes or deaths has been measured.</li>
              </ul>
            </div>
          </div>
        </section>

        <section id="next" className="ovSection ovWrap ovNext">
          <div>
            <h2>From pilot to a road authority</h2>
            <p className="ovBody">
              A supervised trial, a privacy review and an agreed way to mark hazards as repaired
              come first. The plan lists who runs it, what it costs and what is still missing.
            </p>
          </div>
          <div className="ovActions">
            <a
              className="ovBtn ovBtnInk"
              href={doc('Deployment.md')}
              target="_blank"
              rel="noreferrer"
            >
              Read the deployment plan
            </a>
            <a className="ovBtn" href={doc('Verification.md')} target="_blank" rel="noreferrer">
              Engineering report
            </a>
          </div>
        </section>
      </main>

      <footer className="ovFoot">
        <div className="ovWrap">
          <p>
            <ShieldCheck /> Simulation. No emergency service is connected. In a real emergency in
            India, call 112. Never use the app while riding.
          </p>
          <p>
            Map data © OpenStreetMap contributors. Ideas combined from the Configure 2026 projects
            Golden Hour, HazardMesh and TripGuard. Their code and results are not part of RoadRelay.
          </p>
        </div>
      </footer>
    </div>
  )
}

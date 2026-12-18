import { useState, useEffect, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  LayoutDashboard,
  MapPinned,
  History,
  Wifi,
  WifiOff,
  HelpCircle,
  MapPin,
  ChartSpline,
  Zap,
  ChevronDown,
  Motorbike,
  Activity,
  Gauge,
  TriangleAlert,
  ArrowRight,
  ChevronRight,
  Play,
  Pause,
  RotateCcw,
  Disc3,
  ShieldCheck,
  CloudCheck,
  Download,
  Plus,
  Radio,
  Clock3,
  ArrowUpRight,
  TriangleRight,
  FileClock,
  Route,
  AudioLines,
  AlertOctagon,
} from 'lucide-react'
import { hazards, forecast, pack, mergePack, type Log } from './engine.ts'
import { MapView } from './Map.tsx'
import { useRide } from './useRide.ts'
import { km, range, sector, lengthM } from './route.ts'
import { CheckIn, Modal, HazardInfo, Forecast, ReportForm, Receipt, time } from './Panels.tsx'
import './style.css'

const pages = ['Ride monitor', 'Hazard desk', 'Event log']
const nav = [LayoutDashboard, MapPinned, History]
const scenarios = [
  { label: 'Rider fall', icon: AlertOctagon, detail: 'Start a 12-second safety check' },
  { label: 'Pothole hit', icon: Activity, detail: 'Register a bump with continued motion' },
  { label: 'Parked bike drop', icon: Motorbike, detail: 'Test a stationary false alarm' },
  { label: 'Slow tyre leak', icon: Disc3, detail: 'Forecast pressure along the route' },
]
const feedIcons = { Hazard: TriangleAlert, Response: ShieldCheck, System: Radio, Ride: Route }
function EventList({ logs }: { logs: Log[] }) {
  return (
    <div className="feed">
      {logs.map((event) => {
        const Icon = feedIcons[event.category]
        return (
          <div className="event" key={`${event.at}-${event.title}${event.detail}`}>
            <span className={`badge ${event.category}`}>
              <Icon size={17} />
            </span>
            <b>{event.title}</b>
            <span>{event.detail}</span>
            <time>
              {time(event.at)} <span>IST</span>
            </time>
          </div>
        )
      })}
    </div>
  )
}
function App() {
  const { ride: r, send, online, ready, retry, offline, pending, saved, now } = useRide()
  const [page, go] = useState(0)
  const [panel, set] = useState('')
  const [filter, filterBy] = useState('All')
  const [caseId, selectCase] = useState('')
  const [menu, show] = useState(false)
  const [message, setMessage] = useState('')
  const spots = hazards(r.reports, now)
  const { ahead, tyre, margin } = forecast(r, now)
  const h = ahead[0]
  const matched = spots.find((item) => item.key === panel)
  const currentCase = r.cases.find((c) => c.packet.id === (r.active || caseId))
  const finished = r.m >= lengthM
  const stopped = r.speed === 0
  const close = () => {
    set('')
    selectCase('')
  }
  const open = (v: string) => {
    show(false)
    set(v)
  }
  const goto = (n: number) => {
    go(n)
    show(false)
    window.scrollTo(0, 0)
  }
  function scenario(i: number) {
    show(false)
    if (i === 3) {
      send({ type: 'leak' })
      open('Trip forecast')
      return
    }
    const signals = [
      { before: r.speed, speed: 0, g: 4.8, lean: 73 },
      { before: r.speed, speed: r.speed - 2, g: 3.2, lean: 8 },
      { before: 0, speed: 0, g: 3.5, lean: 83 },
    ]
    send({ type: 'shock', signal: signals[i], id: crypto.randomUUID() })
    if (i === 1) goto(1)
  }
  useEffect(() => {
    function click(e: MouseEvent) {
      if (!(e.target as Element).closest('.scenario')) show(false)
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') show(false)
    }
    document.addEventListener('click', click)
    window.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('click', click)
      window.removeEventListener('keydown', key)
    }
  }, [])
  function dialog(title: string, body: ReactNode) {
    return (
      <Modal key={title} title={title} close={close}>
        {body}
      </Modal>
    )
  }
  const active = panel === 'Handoff' || r.active
  const cases = r.cases.map((c) => (
    <button
      key={c.packet.id}
      type="button"
      className="deskRow"
      onClick={() => {
        selectCase(c.packet.id)
        open('Handoff')
      }}
    >
      <FileClock />
      <span>
        Drill · {time(c.packet.at)} IST
        <small>
          {sector(c.packet.m)} · {c.packet.id.slice(0, 8)}
        </small>
      </span>
      <em>{c.received ? 'Received' : 'Pending'}</em>
      <ChevronRight />
    </button>
  ))
  const filtered = r.logs.filter((l) => filter === 'All' || l.category === filter)
  const exportFile = (data: string, name: string) => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
    link.download = name
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  const warn = tyre?.risk && !stopped
  const urgent = margin !== null && margin <= (5 * r.speed) / 3.6 && !stopped && !warn
  return (
    <>
      <header>
        <div className="wrap bar">
          <button type="button" className="brand" onClick={() => goto(0)}>
            <img src="./mark.svg" alt="" />
            RoadRelay
          </button>
          <nav>
            {nav.map((Icon, i) => (
              <button
                type="button"
                key={pages[i]}
                aria-current={page === i ? 'page' : undefined}
                onClick={() => goto(i)}
              >
                <Icon />
                {pages[i]}
              </button>
            ))}
          </nav>
          <div className="tools">
            <button
              type="button"
              className={`network ${offline ? 'off' : ''}`}
              onClick={() => open('Offline mode')}
            >
              {offline ? <WifiOff /> : <Wifi />}
              {offline ? 'Offline' : retry ? 'Retrying' : 'Online'}
              {pending.length > 0 ? ` · ${pending.length}` : ''}
              <ChevronDown />
            </button>
            <button
              type="button"
              className="icon"
              aria-label="How it works"
              onClick={() => open('How it works')}
            >
              <HelpCircle />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {!saved && (
          <div role="alert" className="notice danger">
            Local storage unavailable. This session may be lost when you close the tab.
          </div>
        )}
        {offline && (
          <button type="button" className="offlineBar" onClick={() => open('Offline mode')}>
            <WifiOff /> Offline ·{' '}
            {pending.length
              ? `${pending.length} handoff(s) waiting for sync`
              : ready
                ? 'Map and safety checks available on device'
                : 'Keep this page open until caching finishes'}{' '}
            <ArrowRight />
          </button>
        )}
        <div className="between intro">
          <div>
            <div className="row">
              <h1>{pages[page]}</h1>
              {!page && (
                <span className="sim">
                  <AudioLines />
                  Simulation
                </span>
              )}
            </div>
            <p>
              {page === 0 ? (
                <>
                  <MapPin />
                  Bhubaneswar, Odisha <i /> NH 16
                </>
              ) : page === 1 ? (
                'Review local road reports along NH 16.'
              ) : (
                'Ride decisions and handoffs on this device.'
              )}
            </p>
          </div>
          {page === 0 ? (
            <div className="row actions">
              <button type="button" className="btn" onClick={() => open('Trip forecast')}>
                <ChartSpline />
                Trip forecast
              </button>
              <div className="scenario">
                <button
                  type="button"
                  className="btn dark"
                  onClick={() => show(!menu)}
                  aria-expanded={menu}
                >
                  <Zap />
                  Simulate event
                  <ChevronDown />
                </button>
                {menu && (
                  <div className="drop">
                    {scenarios.map(({ label, detail, icon: Icon }, i) => (
                      <button
                        type="button"
                        key={label}
                        disabled={(stopped && i !== 2) || (i === 3 && r.leakAt !== null)}
                        onClick={() => scenario(i)}
                      >
                        <Icon />
                        <span>
                          {label}
                          <small>{detail}</small>
                        </span>
                      </button>
                    ))}
                    <hr />
                    <button type="button" onClick={() => open('Offline mode')}>
                      <WifiOff />
                      Offline mode
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : page === 1 ? (
            <div className="row actions">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setMessage('')
                  open('Exchange reports')
                }}
              >
                <Download />
                Exchange reports
              </button>
              <button type="button" className="btn dark" onClick={() => open('Report hazard')}>
                <Plus />
                Report hazard
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn dark"
              onClick={() =>
                exportFile(
                  JSON.stringify(
                    { simulation: true, logs: filtered, hazards: spots, handoffs: r.cases },
                    null,
                    2,
                  ),
                  'roadrelay-drill.json',
                )
              }
            >
              <Download />
              Export JSON
            </button>
          )}
        </div>
        {page === 0 && (
          <>
            <div className="dashboard">
              <section className="mapCard card">
                <MapView m={r.m} spots={spots} select={(item) => open(item.key)} />
                <div className="player">
                  <button
                    type="button"
                    className="play"
                    aria-label={
                      stopped ? 'Reset simulation' : r.playing ? 'Pause replay' : 'Play replay'
                    }
                    onClick={() => send({ type: stopped ? 'rewind' : 'play' })}
                  >
                    {stopped ? (
                      <RotateCcw />
                    ) : r.playing ? (
                      <Pause fill="currentColor" />
                    ) : (
                      <Play fill="currentColor" />
                    )}
                  </button>
                  <div className="progress">
                    <div className="between">
                      <b>
                        {finished
                          ? 'Ride complete'
                          : stopped
                            ? 'Stopped for inspection'
                            : 'Ride replay'}
                      </b>
                      <span>
                        {km(r.m).split(' ')[0]} <span>/ {km(lengthM)}</span>
                      </span>
                    </div>
                    <progress value={r.m} max={lengthM} aria-label="Route distance" />
                  </div>
                  <button
                    type="button"
                    className="rate"
                    aria-label={`Replay speed ${r.rate} times`}
                    onClick={() => send({ type: 'rate' })}
                  >
                    {r.rate}×
                  </button>
                  <button
                    type="button"
                    className="icon reset"
                    aria-label="Restart demo"
                    onClick={() => open('Restart demo?')}
                  >
                    <RotateCcw />
                  </button>
                </div>
              </section>
              <section className="riderCard card">
                <div className="between riderHead">
                  <div className="row">
                    <span className="moto">
                      <Motorbike />
                    </span>
                    <div>
                      <h2>Rider 07</h2>
                      <p>{sector(r.m)} · NH 16</p>
                    </div>
                  </div>
                  <span className={`status ${stopped ? 'idle' : ''}`}>
                    <i />
                    {finished ? 'Arrived' : stopped ? 'Stopped' : 'On route'}
                  </span>
                </div>
                <img
                  className="art"
                  src="./rider.webp"
                  alt="Illustration of a helmeted motorcyclist passing the Bhubaneswar skyline"
                />
                <div className="stats">
                  <div>
                    <span>
                      <Gauge />
                      Speed
                    </span>
                    <b>{r.speed}</b> km/h
                  </div>
                  <div>
                    <span>
                      <TriangleRight />
                      Lean
                    </span>
                    <b>{stopped ? 0 : Math.round(6 + 2 * Math.sin((r.m - 2810) / 70))}°</b>
                  </div>
                  <div>
                    <span>
                      <Activity />
                      Impact
                    </span>
                    <b>{stopped ? '1.0' : (1.1 + 0.08 * Math.sin((r.m - 2810) / 38)).toFixed(1)}</b>{' '}
                    g
                  </div>
                </div>
                <button
                  type="button"
                  className={`advisory ${urgent ? 'danger' : (!h && !warn) || stopped ? 'clear' : ''}`}
                  onClick={() => open(warn || stopped || !h || urgent ? 'Trip forecast' : h.key)}
                >
                  <span className="hazIcon">
                    {stopped || (!h && !warn) ? (
                      <ShieldCheck />
                    ) : warn ? (
                      <Disc3 />
                    ) : (
                      <TriangleAlert />
                    )}
                  </span>
                  <span>
                    <strong>
                      {finished
                        ? 'Ride complete'
                        : stopped
                          ? 'Inspection stop'
                          : warn
                            ? 'Tyre pressure falling'
                            : urgent
                              ? `${h.kind} · Slow down`
                              : h
                                ? `${h.kind} ahead`
                                : 'Route clear'}
                    </strong>
                    <small>
                      {finished
                        ? 'Review the event log below'
                        : stopped
                          ? 'View trip forecast to resume'
                          : warn
                            ? `25 psi in ${range(tyre.distance)}`
                            : urgent
                              ? `${Math.max(0, margin)} m braking reserve`
                              : h
                                ? `${range(h.m - r.m)} · ${h.count} rider reports`
                                : 'No confirmed hazards ahead'}
                    </small>
                  </span>
                  <ChevronRight />
                </button>
              </section>
            </div>
            <section className="card log">
              <div className="between logTitle">
                <h2>Recent events</h2>
                <button type="button" className="link" onClick={() => goto(2)}>
                  View event log
                  <ArrowUpRight />
                </button>
              </div>
              <EventList logs={r.logs.slice(0, 3)} />
            </section>
          </>
        )}
        {page === 1 && (
          <section className="card log">
            <div className="between logTitle">
              <h2>Road reports</h2>
              <span>{spots.filter((t) => t.confirmed).length} confirmed</span>
            </div>
            {spots.map((item) => (
              <button
                type="button"
                className="deskRow"
                key={item.key}
                onClick={() => open(item.key)}
              >
                <span className="badge Hazard">
                  <TriangleAlert />
                </span>
                <span>
                  {item.kind}
                  <small>
                    {sector(item.m)} · {item.m} m from start · {item.count} rider
                    {item.count === 1 ? '' : 's'}
                  </small>
                </span>
                <em className={item.confirmed ? '' : 'gray'}>
                  {item.confirmed ? 'Confirmed' : 'Pending'}
                </em>
                <ChevronRight />
              </button>
            ))}
            {!spots.length && <p>No current reports. Add one above to start a local review.</p>}
          </section>
        )}
        {page === 2 && (
          <>
            {!!cases.length && (
              <section className="card log">
                <h2 className="logTitle">Demo handoffs</h2>
                {cases}
              </section>
            )}
            <section className="card log">
              <div className="filters">
                {['All', 'Hazard', 'Ride', 'Response', 'System'].map((cat) => (
                  <button
                    type="button"
                    key={cat}
                    aria-pressed={cat === filter}
                    onClick={() => filterBy(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <EventList logs={filtered} />
              {!filtered.length && <p>No {filter.toLowerCase()} events in this replay yet.</p>}
            </section>
          </>
        )}
        <footer>
          <span>
            <ShieldCheck /> Synthetic telemetry · No emergency services connected
          </span>
          <button type="button" className="link" onClick={() => open('Offline mode')}>
            {ready ? <CloudCheck /> : <Clock3 />}
            {ready ? 'Offline ready' : 'Check offline access'}
          </button>
        </footer>
      </main>
      {r.check ? (
        <CheckIn ride={r} now={now} send={send} />
      ) : active && currentCase ? (
        <Modal
          title="Emergency handoff"
          close={() => {
            send({ type: 'close' })
            close()
          }}
        >
          <Receipt item={currentCase} offline={offline} />
          <button
            type="button"
            className="btn dark wide"
            onClick={() => {
              send({ type: 'close' })
              close()
              goto(2)
            }}
          >
            View event log <ArrowRight />
          </button>
        </Modal>
      ) : matched ? (
        dialog(matched.kind, <HazardInfo h={matched} ride={r} send={send} close={close} />)
      ) : panel === 'Exchange reports' ? (
        dialog(
          panel,
          <>
            <p>
              Move synthetic reports between two devices by file, even offline. Only rider numbers,
              report times, types and positions along this route are shared.
            </p>
            <button
              type="button"
              className="btn wide"
              onClick={() => exportFile(pack(r.reports, Date.now()), 'nh16-reports.json')}
            >
              <Download />
              Save report file
            </button>
            <hr />
            <h3>Merge evidence</h3>
            <p>
              Choose a RoadRelay JSON file from this corridor. A rider still counts once per hazard.
              Only import files from people you trust.
            </p>
            <input
              aria-label="Import reports"
              type="file"
              accept=".json,application/json"
              onChange={async (e) => {
                const file = e.target.files?.[0]
                if (!file) return
                e.target.value = ''
                try {
                  if (file.size > 150000) throw Error('File too large')
                  const source = await file.text()
                  const { added } = mergePack(r.reports, source, Date.now())
                  send({ type: 'merge', source })
                  setMessage(`${added} new reports merged. Duplicate and expired records skipped.`)
                } catch {
                  setMessage(
                    'Import rejected. Use a valid NH 16 report file, up to 1,000 reports and 150 KB.',
                  )
                }
              }}
            />
            <p role="status">{message}</p>
          </>,
        )
      ) : panel === 'Report hazard' ? (
        dialog(panel, <ReportForm ride={r} send={send} close={close} />)
      ) : panel === 'Trip forecast' ? (
        dialog(panel, <Forecast ride={r} send={send} now={now} />)
      ) : panel === 'Restart demo?' ? (
        dialog(
          panel,
          <>
            <p>
              Restore the sample ride, hazards and event log. Pending handoffs and the last 20
              acknowledged records stay on this device.
            </p>
            <button
              type="button"
              className="btn dark wide"
              onClick={() => {
                send({ type: 'rewind' })
                close()
              }}
            >
              Restart demo
            </button>
          </>,
        )
      ) : panel === 'Offline mode' ? (
        dialog(
          panel,
          <>
            <div className="notice clear">
              <CloudCheck />
              <div>
                <strong>{ready ? 'Offline pack ready' : 'Offline pack unavailable'}</strong>
                <p>
                  {ready
                    ? 'The map, rider checks, forecast and QR handoff can run without data.'
                    : 'Use the production build over HTTPS or localhost and allow browser storage. Keep this tab open until ready.'}
                </p>
              </div>
            </div>
            <div className="facts">
              <div>
                <Wifi /> Browser network <b>{online ? 'Online' : 'Offline'}</b>
              </div>
              <div>
                <FileClock /> Pending handoffs <b>{pending.length}</b>
              </div>
            </div>
            <p>
              Offline mode pauses uploads. Demo handoffs retry while this tab is open and online.
              Reports and ride history stay local.
            </p>
            {retry && <p role="alert">Demo server unavailable. Waiting for acknowledgement.</p>}
            <button
              type="button"
              className="btn dark wide"
              onClick={() => {
                send({ type: 'offline' })
                close()
              }}
            >
              {r.offline ? <Wifi /> : <WifiOff />}
              {r.offline ? 'Disable offline mode' : 'Enable offline mode'}
            </button>
          </>,
        )
      ) : panel === 'How it works' ? (
        dialog(
          panel,
          <>
            <p>
              RoadRelay is a two-wheeler safety simulator for the Road Safety Hackathon 2027. All
              ride data, response units and hospital capacity are synthetic.
            </p>
            <h3>1. Look ahead</h3>
            <p>
              Play the ride and inspect a hazard. Three distinct reports within 15 minutes qualify a
              50 m road segment for a warning.
            </p>
            <h3>2. Compare a safer approach</h3>
            <p>
              Open Trip forecast. Compare braking distance on wet roads, or trigger a tyre leak and
              stop for inspection.
            </p>
            <h3>3. Test a fall offline</h3>
            <p>
              Switch Online to offline mode. Simulate a rider fall. Tap “I’m OK” within 12 seconds
              to cancel, or wait for a QR handoff. Reconnect to sync with the demo server.
            </p>
            <small>
              For supervised demonstrations only. Never use while riding. In a real emergency in
              India, call 112.
            </small>
          </>,
        )
      ) : null}
    </>
  )
}
const root = document.getElementById('root')
if (root) createRoot(root).render(<App />)

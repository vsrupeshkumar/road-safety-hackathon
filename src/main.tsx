import {
  Activity,
  AlertOctagon,
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  ChartSpline,
  ChevronDown,
  ChevronRight,
  Clock3,
  CloudCheck,
  Disc3,
  Download,
  FileClock,
  HelpCircle,
  MapPin,
  Moon,
  Motorbike,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Route,
  Search,
  ShieldCheck,
  SkipForward,
  Sun,
  Timer,
  TriangleAlert,
  UserRound,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { approachPoint, brakingAt, forecast, hazards, type Log, mergePack, pack } from './engine.ts'
import { HazardDesk } from './HazardDesk.tsx'
import { useCases } from './useCases.ts'
import { useCaseHistory } from './useCaseHistory.ts'
import { Extra, type ExtraPage, extraPages } from './Extra.tsx'
import { Live, Weather } from './Live.tsx'
import { CheckIn, Forecast, HazardInfo, Modal, Receipt, ReportForm, time } from './Panels.tsx'
import { type Language, languages, riderText, usePreference } from './preferences.ts'
import { RoadStage } from './RoadStage.tsx'
import { invitation, useRelay, useWeather } from './relay.ts'
import { hazardDistance, km, lengthM, range, sector } from './route.ts'
import { useRide } from './useRide.ts'
import './style.css'
import { Instrument } from './Instrument.tsx'
import './map.css'
import { Dock, pages } from './Dock.tsx'
import { Practice } from './Practice.tsx'
import { RideStory } from './RideStory.tsx'
import './studio.css'
import './review.css'
import './skin.css'
import './overview.css'
import './editorial.css'
import './copilot.css'
import './account.css'
import './identity.css'
import { Overview } from './Overview.tsx'
import { CoPilot, useVoice } from './CoPilot.tsx'

const invite = invitation(location.hash)
if (invite) history.replaceState(null, '', '#live')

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
// Cross-fade between screens where the browser supports view transitions and motion is welcome.
function transition(apply: () => void) {
  const d = document as Document & { startViewTransition?: (f: () => void) => unknown }
  if (d.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    d.startViewTransition(() => flushSync(apply))
  else apply()
}

function App() {
  const {
    ride: r,
    send,
    online,
    ready,
    retry,
    offline,
    pending,
    saved,
    repaired,
    rejected,
    retryNow,
    now,
  } = useRide()
  const [pendingInvite, setPendingInvite] = useState(invite)
  const hashPage = () =>
    ({ '#ride': 0, '#hazards': 1, '#events': 2, '#live': 3 })[location.hash as '#ride'] ?? -1
  const [page, go] = useState(() => Math.max(0, hashPage()))
  const extraOf = (): '' | ExtraPage => {
    const id = location.hash.slice(1).split('=')[0]
    return (extraPages as string[]).includes(id) ? (id as ExtraPage) : ''
  }
  const [extra, setExtra] = useState<'' | ExtraPage>(extraOf)
  const [site, setSite] = useState(() => hashPage() < 0 && !extraOf())
  const [theme, changeTheme] = usePreference('theme', ['day', 'night'] as const)
  const dark = theme === 'night'
  const [lang, setLang] = usePreference<Language>(
    'language',
    languages.map(([l]) => l),
  )
  const t = riderText[lang]
  const [voice, setVoicePref] = usePreference('voice', ['off', 'on'] as const)
  const heard = useVoice(r, now, lang, voice === 'on')
  const weather = useWeather(offline)
  const relay = useRelay(offline, now)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', dark ? '#0f1725' : '#ffffff')
  }, [theme, dark])
  useEffect(() => {
    const apply = () => {
      const n = hashPage()
      const page = extraOf()
      setExtra(page)
      setSite(n < 0 && !page)
      if (n >= 0) go(n)
    }
    const sync = () => transition(apply)
    addEventListener('hashchange', sync)
    return () => removeEventListener('hashchange', sync)
  }, [])
  const [timeline, upcoming] = useState(false)
  const [panel, set] = useState('')
  const [filter, filterBy] = useState('All')
  const [caseId, selectCase] = useState('')
  const [menu, show] = useState(false)
  const [message, setMessage] = useState('')
  const relayCount = relay.group?.queue.length ?? 0
  const spots = hazards(r.reports, now)
  const caseTools = useCases(spots, r.m, now, (key) => send({ type: 'resolve', key }))
  useCaseHistory(caseTools.cases)
  const { ahead, tyre, margin, urgent: forecastUrgent } = forecast(r, now)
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
    // The forecast is a controlled comparison. Keep its starting distance fixed.
    if ((v === 'Trip forecast' || v === 'Brake practice') && r.playing) send({ type: 'play' })
    show(false)
    set(v)
  }
  const goto = (n: number) => {
    if (n === 3 && r.playing) send({ type: 'play' })
    history.replaceState(
      null,
      '',
      `${location.pathname}${location.search}#${['ride', 'hazards', 'events', 'live'][n]}`,
    )
    if (n === 0) upcoming(false)
    setExtra('')
    setSite(false)
    go(n)
    show(false)
    window.scrollTo(0, 0)
  }
  function scenario(i: number) {
    show(false)
    upcoming(false)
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
      <em>{c.received ? 'Received' : rejected.has(c.packet.id) ? 'Rejected' : 'Pending'}</em>
      <ChevronRight />
    </button>
  ))
  const [search, find] = useState('')
  const filtered = r.logs.filter(
    (l) =>
      (filter === 'All' || l.category === filter) &&
      [l.title, l.detail, l.category].some((value) =>
        value.toLowerCase().includes(search.trim().toLowerCase()),
      ),
  )
  const exportFile = (data: string, name: string) => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
    link.download = name
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  const warn = tyre?.risk && !stopped
  const urgent = forecastUrgent && !stopped && !warn
  if (site)
    return (
      <Overview
        r={r}
        spots={spots}
        now={now}
        offline={offline}
        dark={dark}
        theme={() => changeTheme(dark ? 'day' : 'night')}
        open={goto}
      />
    )
  if (extra)
    return (
      <Extra
        page={extra}
        dark={dark}
        theme={() => changeTheme(dark ? 'day' : 'night')}
        back={() => goto(0)}
        spots={spots}
        now={now}
      />
    )
  return (
    <>
      <header>
        <div className="wrap bar">
          <button
            type="button"
            className="brand"
            aria-label="RoadRelay home"
            onClick={() => {
              history.replaceState(null, '', `${location.pathname}#overview`)
              setSite(true)
              window.scrollTo(0, 0)
            }}
          >
            <img src="./mark.svg" alt="" />
            RoadRelay
          </button>
          <Dock
            page={page}
            go={(n) => transition(() => goto(n))}
            film={() => {
              if (r.playing) send({ type: 'play' })
              open('Ride film')
            }}
          />
          <div className="tools">
            <Weather weather={weather} />
            <button
              type="button"
              className="icon"
              aria-label={dark ? 'Day mode' : 'Night mode'}
              onClick={() => changeTheme(dark ? 'day' : 'night')}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <button
              type="button"
              className={`network ${offline ? 'off' : ''}`}
              onClick={() => open('Offline mode')}
            >
              {offline ? <WifiOff /> : <i />}
              {offline ? 'Offline' : rejected.size ? 'Review sync' : retry ? 'Retrying' : 'Online'}
              {pending.length + relayCount > 0 ? ` · ${pending.length + relayCount}` : ''}
              <ChevronDown />
            </button>
            <button
              type="button"
              className="icon"
              aria-label="Account"
              onClick={() => {
                location.hash = 'account'
              }}
            >
              <UserRound />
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
      <main
        className={page === 0 || page === 3 ? 'workbench' : 'records wrap'}
        data-ride={['ride', 'hazards', 'events', 'live'][page]}
      >
        {repaired && (
          <div role="status" className="notice">
            Some saved ride data was invalid. Valid records were kept.
          </div>
        )}
        {!saved && (
          <div role="alert" className="notice danger">
            Local storage unavailable. This session may be lost when you close the tab.
          </div>
        )}
        {offline && (
          <button type="button" className="offlineBar" onClick={() => open('Offline mode')}>
            <WifiOff /> Offline ·{' '}
            {pending.length + relayCount
              ? `${pending.length + relayCount} waiting for sync`
              : ready
                ? 'Map and safety checks available on device'
                : 'Keep this page open until caching finishes'}{' '}
            <ArrowRight />
          </button>
        )}
        {(page === 1 || page === 2) && (
          <div className="between intro">
            <div>
              <div className="row">
                <h1>{pages[page]}</h1>
                <span className="sim">
                  <AudioLines />
                  Simulation
                </span>
              </div>
              <p>
                {page === 1
                  ? 'Select a report or map pin to inspect the evidence.'
                  : 'Ride decisions and handoffs saved on this device.'}
              </p>
            </div>
            {page === 1 ? (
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
        )}
        {page === 3 && (
          <Live
            invite={pendingInvite}
            clearInvite={() => setPendingInvite('')}
            relay={relay}
            dark={dark}
            offline={offline}
            now={now}
            lang={lang}
            setLang={setLang}
          />
        )}

        {page === 0 && (
          <div className="workspace replay" data-playing={r.playing}>
            <section className="mapStage" aria-label="Ride map">
              <RoadStage
                practice={() => open('Brake practice')}
                surface={() => send({ type: 'surface' })}
                dark={dark}
                ride={r}
                spots={spots}
                select={(item) => open(item.key)}
              />
              <div className="player">
                <button
                  type="button"
                  className="play"
                  aria-label={
                    finished
                      ? 'Reset simulation'
                      : stopped
                        ? 'Inspect tyre'
                        : r.playing
                          ? 'Pause replay'
                          : 'Play replay'
                  }
                  onClick={() =>
                    finished
                      ? open('Restart demo?')
                      : stopped
                        ? open('Trip forecast')
                        : send({ type: 'play' })
                  }
                >
                  {finished ? (
                    <RotateCcw />
                  ) : stopped ? (
                    <Disc3 />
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
                  <input
                    type="range"
                    className="seek"
                    min={0}
                    max={lengthM}
                    value={Math.round(r.m)}
                    disabled={stopped && !finished}
                    onChange={(e) => send({ type: 'seek', m: Number(e.target.value) })}
                    aria-label="Route distance"
                    aria-valuetext={range(r.m)}
                    style={{
                      backgroundImage:
                        'linear-gradient(to right, var(--track) ' +
                        (r.m * 100) / lengthM +
                        '%, var(--line) 0)',
                    }}
                  />
                </div>
                <button
                  type="button"
                  className="icon skip"
                  aria-label="Jump to next hazard"
                  title="Jump to next hazard"
                  disabled={stopped || !h}
                  onClick={() => {
                    const next = ahead.find((a) => approachPoint(r, a) > r.m)
                    if (next) send({ type: 'seek', m: approachPoint(r, next) })
                    else open('Trip forecast')
                  }}
                >
                  <SkipForward />
                </button>
                <button
                  type="button"
                  className="rate"
                  title="Change replay speed"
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
            <aside
              className="side"
              onPointerMove={(event) => {
                if (event.pointerType !== 'mouse') return
                const panel = event.currentTarget
                const box = panel.getBoundingClientRect()
                panel.style.setProperty(
                  '--shine',
                  `${event.clientX - box.left}px ${event.clientY - box.top}px`,
                )
              }}
            >
              <div className="sideContent">
                <div className="trip">
                  <div className="between">
                    <span className="kicker">
                      <MapPin />
                      Bhubaneswar, Odisha
                    </span>
                    <span className="sim">
                      <AudioLines />
                      Simulation
                    </span>
                  </div>
                  <h1 className="journey">
                    Baramunda <ArrowRight /> Vani Vihar
                  </h1>
                  <p>
                    NH 16 <i /> {km(lengthM)} <i /> {km(lengthM - r.m)} remaining
                  </p>
                </div>
                <Instrument ride={r} expand={() => open('Rider view')} />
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
                                : 'No alerts ahead'}
                    </strong>
                    <small>
                      {finished
                        ? 'Review your ride in Event log'
                        : stopped
                          ? 'View trip forecast to resume'
                          : warn
                            ? `25 psi in ${range(tyre.distance)}`
                            : urgent
                              ? margin !== null && margin < 0
                                ? `${-margin} m stopping shortfall`
                                : `${margin ?? 0} m braking reserve`
                              : h
                                ? `${h.count} rider reports · ${Math.max(1, Math.round(((h.m - r.m) * 3.6) / r.speed))} s away`
                                : 'Stay aware of road conditions'}
                    </small>
                  </span>
                  {h && !stopped && !warn && <b className="gap">{hazardDistance(h.m - r.m)}</b>}
                  <ChevronRight />
                </button>

                <section className="activity">
                  <div className="between logTitle">
                    <div className="switch">
                      <button
                        type="button"
                        aria-pressed={!timeline}
                        onClick={() => upcoming(false)}
                      >
                        Recent events
                      </button>
                      <button type="button" aria-pressed={timeline} onClick={() => upcoming(true)}>
                        Road ahead
                      </button>
                    </div>
                    <button
                      type="button"
                      className="link"
                      onClick={() => goto(timeline ? 1 : 2)}
                      aria-label={timeline ? 'View all reports' : 'View all events'}
                    >
                      View all <ArrowUpRight />
                    </button>
                  </div>
                  {timeline ? (
                    <>
                      {ahead.slice(0, 4).map((a) => (
                        <div className="aheadRow" key={a.key}>
                          <button type="button" onClick={() => open(a.key)}>
                            <span className="badge Hazard">
                              <TriangleAlert />
                            </span>
                            <span>
                              {a.kind}
                              <small>
                                {sector(a.m)} · {a.count} reports
                              </small>
                            </span>
                          </button>
                          <span>{hazardDistance(a.m - r.m)}</span>
                          <button
                            type="button"
                            className="icon"
                            aria-label={`Replay approach to ${a.kind}`}
                            title="Replay approach"
                            disabled={stopped}
                            onClick={() => send({ type: 'seek', m: approachPoint(r, a) })}
                          >
                            <SkipForward />
                          </button>
                        </div>
                      ))}
                      {!ahead.length && <p>No confirmed hazards ahead.</p>}
                    </>
                  ) : (
                    <EventList logs={r.logs.slice(0, 3)} />
                  )}
                </section>
              </div>
              <div className="sideFoot">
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
                        <button type="button" onClick={() => open('Brake practice')}>
                          <Timer /> Practise at a crossing
                        </button>
                        <button type="button" onClick={() => open('Offline mode')}>
                          <WifiOff />
                          Offline mode
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </aside>
          </div>
        )}
        {page === 1 && (
          <HazardDesk
            spots={spots}
            open={open}
            m={r.m}
            dark={dark}
            now={now}
            wet={r.wet}
            caseTools={caseTools}
          />
        )}
        {page === 2 && (
          <>
            <CoPilot
              r={r}
              spots={spots}
              now={now}
              lang={lang}
              voice={voice === 'on'}
              setVoice={(on) => setVoicePref(on ? 'on' : 'off')}
              last={heard}
            />
            {!!cases.length && (
              <section className="card log">
                <h2 className="logTitle">Demo handoffs</h2>
                {cases}
              </section>
            )}
            <section className="card log eventLedger">
              <div className="ledgerTools">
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
                <label className="findEvent">
                  <Search />
                  <input
                    type="search"
                    placeholder="Search events"
                    aria-label="Search events"
                    value={search}
                    onChange={(e) => find(e.target.value)}
                  />
                </label>
              </div>
              <EventList logs={filtered} />
              {!filtered.length && (
                <p className="noMatches">
                  No events match your selection.{' '}
                  <button
                    className="link"
                    type="button"
                    onClick={() => {
                      find('')
                      filterBy('All')
                    }}
                  >
                    Clear filters
                  </button>
                </p>
              )}
            </section>
          </>
        )}
        <footer>
          <span>
            <ShieldCheck /> {page === 3 ? 'GPS is optional' : 'Simulation'} · No emergency dispatch
          </span>
          <button type="button" className="link" onClick={() => open('Offline mode')}>
            {ready ? <CloudCheck /> : <Clock3 />}
            {ready ? 'Offline ready' : 'Check offline access'}
          </button>
        </footer>
      </main>
      {r.check ? (
        <CheckIn lang={lang} ride={r} now={now} send={send} />
      ) : panel === 'Brake practice' ? (
        <Practice dark={dark} initialWet={r.wet} close={close} />
      ) : panel === 'Ride film' ? (
        <RideStory close={close} />
      ) : active && currentCase ? (
        <Modal
          title="Emergency handoff"
          close={() => {
            send({ type: 'close' })
            close()
          }}
        >
          {!saved && (
            <p role="alert">Storage is unavailable. Copy the details before closing this tab.</p>
          )}
          <Receipt
            item={currentCase}
            offline={offline}
            rejected={rejected.has(currentCase.packet.id)}
          />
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
        dialog(
          matched.kind,
          <HazardInfo
            h={matched}
            ride={r}
            send={send}
            close={close}
            approach={
              page === 1 && matched.confirmed && !stopped && r.leakAt === null && matched.m > 0
                ? () => {
                    send({ type: 'seek', m: approachPoint(r, matched) })
                    close()
                    // The flat map is the default view. This action asks for the 3D approach.
                    history.replaceState(null, '', `${location.pathname}?view=3d${location.hash}`)
                    goto(0)
                  }
                : undefined
            }
          />,
        )
      ) : panel === 'Rider view' ? (
        dialog(
          panel,
          <div className="focusRide" lang={lang}>
            <div className="seg">
              {languages.map(([l, name]) => (
                <button
                  key={l}
                  type="button"
                  lang={l}
                  aria-pressed={l === lang}
                  onClick={() => setLang(l)}
                >
                  {name}
                </button>
              ))}
            </div>
            <div className="speedDial">
              <b>{r.speed}</b> km/h
            </div>
            <h3>
              {finished ? t.end : stopped ? t.inspect : warn ? t.leak : h ? t[h.kind] : t.clear}
            </h3>
            {h && !stopped && !warn && (
              <>
                <strong>{hazardDistance(h.m - r.m)}</strong>
                <p>
                  {urgent
                    ? t.slow
                    : t.brake +
                      ' · ' +
                      Math.max(0, brakingAt(r.speed, r.wet, h.m - r.m).timeLeft).toFixed(1) +
                      ' s'}
                </p>
              </>
            )}
            <button
              type="button"
              className="btn dark wide"
              onClick={() => {
                if (stopped) close()
                else send({ type: 'play' })
              }}
            >
              {stopped ? t.close : r.playing ? t.pause : t.play}
            </button>
            <p>{t.drill}</p>
          </div>,
        )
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
              <div>
                <Radio /> Queued group reports<b>{relayCount}</b>
              </div>
            </div>
            <p>
              Offline mode pauses uploads. Demo handoffs retry while this tab is open and online.
              Live group reports also wait for a connection and expire after 15 minutes.
            </p>
            {!offline && retry && (
              <p role="status">Waiting for a matching receipt. Retrying automatically.</p>
            )}
            {rejected.size > 0 && (
              <p role="alert">
                {rejected.size} rejected by the demo server. Review these handoffs in the event log.
              </p>
            )}
            {!offline && (retry || rejected.size > 0) && (
              <button type="button" className="btn wide" onClick={retryNow}>
                Retry pending handoffs
              </button>
            )}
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
              Live ride uses optional phone GPS and group reports. Start it while parked. Ride
              monitor, Hazard desk and Event log use simulated data. Emergency response and capacity
              are fictional.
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

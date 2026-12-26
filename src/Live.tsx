import { prioritize, record, gapMs, recoveryMs, type Reading } from './approach.ts'
import { motionState, remember, speedOf, type MotionFix } from './motion.ts'
import { packVote, readVote, voteFresh, type Vote } from './transfer.ts'
import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  ArrowUpRight,
  CloudSun,
  CloudRain,
  LocateFixed,
  Navigation,
  Users,
  Plus,
  ArrowRight,
  MessageSquare,
  Signal,
  Square,
  Share2,
  TriangleAlert,
  Hospital,
  Check,
  Copy,
} from 'lucide-react'
import { Jolts } from './Jolts.tsx'
import { LiveVoice, useLiveVoice } from './LiveVoice.tsx'
import { testRide, testRideAt } from './liveVoice.ts'
import type { Language } from './preferences.ts'
import { MapView } from './Map.tsx'
import { Modal, time } from './Panels.tsx'
import { kinds, type Hazard } from './engine.ts'
import {
  lengthM,
  sector,
  range,
  project,
  distance,
  coordinates,
  location as pinAt,
  osmLink,
  hospitals,
} from './route.ts'
import { invitation, type useRelay, type useWeather } from './relay.ts'

export function Weather({ weather }: { weather: ReturnType<typeof useWeather> }) {
  const { data: w, cached } = weather
  const [open, show] = useState(false)
  const Icon = w && w.rain > 0 ? CloudRain : CloudSun
  return (
    <>
      <button type="button" className="weather" onClick={() => show(true)}>
        <Icon />
        {w ? `${Math.round(w.temp)}°C` : 'Weather'}
        {cached && w ? <span className="saved"> · Saved</span> : ''}
      </button>
      {open && (
        <Modal title="Bhubaneswar weather" close={() => show(false)}>
          {w ? (
            <>
              <p>
                {cached ? 'Saved estimate' : 'Model estimate'} ·{' '}
                {new Date(w.at).toLocaleDateString('en-IN', {
                  dateStyle: 'medium',
                  timeZone: 'Asia/Kolkata',
                })}
                , {time(w.at).slice(0, 5)} IST
              </p>
              <div className="facts">
                <div>
                  Air temperature<b>{w.temp} °C</b>
                </div>
                <div>
                  Precipitation over 15 minutes<b>{w.rain} mm</b>
                </div>
                <div>
                  Wind at 10 m<b>{w.wind} km/h</b>
                </div>
              </div>
            </>
          ) : (
            <p>Weather unavailable. Reconnect to get a reading.</p>
          )}
          <p>
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
              Open-Meteo ↗
            </a>{' '}
            · City estimate at 20.29° N, 85.82° E. Road surface conditions can differ. Choose wet or
            dry manually in Trip forecast.
          </p>
          {!weather.offline && (
            <>
              <button
                type="button"
                className="btn wide"
                disabled={weather.feedback === 'Refreshing…'}
                onClick={weather.direct}
              >
                Refresh from Open-Meteo
              </button>
              <small>
                This contacts Open-Meteo from your browser. Your GPS position stays private.
              </small>
              <p role="status">{weather.feedback}</p>
            </>
          )}
        </Modal>
      )}
    </>
  )
}
function current(fix: GeolocationPosition | undefined, now: number): fix is GeolocationPosition {
  return !!fix && now - fix.timestamp < 30000 && now >= fix.timestamp - 3000
}

function validFix({ coords, timestamp }: GeolocationPosition) {
  return (
    !!coords &&
    Number.isFinite(timestamp) &&
    timestamp <= Date.now() + 3000 &&
    Number.isFinite(coords.latitude) &&
    Math.abs(coords.latitude) <= 90 &&
    Number.isFinite(coords.longitude) &&
    Math.abs(coords.longitude) <= 180 &&
    Number.isFinite(coords.accuracy) &&
    coords.accuracy >= 0
  )
}

// A clearly labelled test mode for reviewers and browser tests away from Bhubaneswar.
// It feeds a parked phone at fixed test coordinates (NH 16, 2.8 km from Baramunda,
// speed 0, ±8 m) once a second. It never alters the real geofence, and the page
// shows a persistent banner while it runs. Open /?gps=test-parked#live to use it.
export const testParked = { latitude: 20.28775, longitude: 85.81232, accuracy: 8, speed: 0 }
export const simulatedGps = () => new URLSearchParams(location.search).get('gps') === 'test-parked'

function useGPS() {
  const [active, start] = useState(false)
  /** The test ride feeds made-up fixes through the same code as a real phone. */
  const [riding, ride] = useState(false)
  const [{ fix, track, fixes }, setGps] = useState<{
    fix?: GeolocationPosition
    track: Reading[]
    fixes: MotionFix[]
  }>({
    track: [],
    fixes: [],
  })
  function update(p?: GeolocationPosition) {
    setGps((prev) => {
      if (!p) return { track: [], fixes: [] }
      if (prev.fix && p.timestamp < prev.fix.timestamp) return prev
      // An old cached fix must not end an outage.
      if (!prev.fix && p.timestamp <= (prev.track.at(-1)?.t ?? -Infinity)) return prev
      const { latitude, longitude, accuracy } = p.coords
      // iOS reports −1 for an unknown speed. Unknown is never "stopped".
      const speed = speedOf(p.coords.speed)
      const { m, offset } = project(latitude, longitude)
      const history = prev.fix?.timestamp === p.timestamp ? [] : prev.track
      const onRoute = offset <= 80 && accuracy <= 50
      return {
        fix: p,
        track: offset <= 80 ? record(history, { t: p.timestamp, m, accuracy, speed }) : [],
        // Leaving the route ends the stop evidence: a parked report must be on the corridor.
        fixes: onRoute ? remember(prev.fixes, { t: p.timestamp, m, accuracy, speed, onRoute }) : [],
      }
    })
  }
  const lastReading = track.at(-1)?.t
  useEffect(() => {
    if (lastReading == null) return
    const timer = setTimeout(
      () => {
        setGps((prev) =>
          prev.track.at(-1)?.t === lastReading ? { ...prev, track: [], fixes: [] } : prev,
        )
      },
      Math.max(0, lastReading + recoveryMs + 1 - Date.now()),
    )
    return () => clearTimeout(timer)
  }, [lastReading])
  const [error, fail] = useState('')
  useEffect(() => {
    if (!active) return
    let live = true
    const denied = () => {
      live = false
      update(undefined)
      fail('Location blocked. Allow location in site settings and try again.')
      start(false)
    }
    if (riding) {
      const from = Date.now()
      const feed = () => {
        const second = Math.round((Date.now() - from) / 1000)
        if (second >= testRide.seconds) {
          toggle()
          return
        }
        const m = testRideAt(second)
        if (m === null) return
        const [latitude, longitude] = pinAt(m).split(', ').map(Number)
        update({
          coords: {
            latitude,
            longitude,
            accuracy: 8,
            speed: testRide.metresPerSecond,
            altitude: null,
            altitudeAccuracy: null,
            heading: null,
          },
          timestamp: Date.now(),
        } as unknown as GeolocationPosition)
      }
      feed()
      const timer = setInterval(feed, 1000)
      return () => {
        live = false
        clearInterval(timer)
      }
    }
    if (simulatedGps()) {
      const feed = () =>
        update({
          coords: { ...testParked, altitude: null, altitudeAccuracy: null, heading: null },
          timestamp: Date.now(),
        } as unknown as GeolocationPosition)
      feed()
      const timer = setInterval(feed, 1000)
      return () => {
        live = false
        clearInterval(timer)
      }
    }
    try {
      if (!navigator.geolocation) {
        fail('GPS requires HTTPS and location access.')
        start(false)
        return
      }
      const geo = navigator.geolocation
      const id = geo.watchPosition(
        (p) => {
          if (!live) return
          if (!validFix(p)) {
            fail('Invalid GPS reading. Waiting for a new fix.')
            update(undefined)
            return
          }
          fail('')
          update(p)
        },
        (e) => {
          if (!live) return
          if (e.code === 1) denied()
          else {
            // Hide the fix immediately. Keep only time-limited corridor samples.
            // A GPS error also ends any stop evidence.
            setGps((prev) => ({ track: prev.track, fixes: [] }))
            fail('Waiting for a GPS fix. Move to an open area when safe.')
          }
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
      )
      // A suspended page cannot vouch that the rider stayed still.
      const suspend = () => {
        if (document.hidden) setGps((prev) => ({ ...prev, fixes: [] }))
      }
      document.addEventListener('visibilitychange', suspend)
      return () => {
        live = false
        geo.clearWatch(id)
        document.removeEventListener('visibilitychange', suspend)
      }
    } catch {
      denied()
    }
  }, [active, riding])
  function toggle() {
    update(undefined)
    fail('')
    ride(false)
    start(!active)
  }
  function testDrive() {
    toggle()
    ride(true)
  }
  return { active, riding, fix, track, fixes, error, toggle, testDrive }
}
function useNetwork() {
  const net = (navigator as Navigator & { connection?: EventTarget & { effectiveType?: string } })
    .connection
  const [value, set] = useState(net?.effectiveType)
  useEffect(() => {
    const change = () => set(net?.effectiveType)
    net?.addEventListener('change', change)
    return () => net?.removeEventListener('change', change)
  }, [net])
  return value?.toUpperCase()
}
function CopyText({ text }: { text: string }) {
  const [status, set] = useState('')
  return (
    <button
      type="button"
      className="btn"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          set('Copied')
        } catch {
          set('Select text above')
        }
      }}
    >
      {status === 'Copied' ? <Check /> : <Copy />}
      {status || 'Copy'}
    </button>
  )
}
export function Live({
  now,
  relay,
  dark,
  invite,
  clearInvite,
  offline,
  lang,
  setLang,
}: {
  now: number
  relay: ReturnType<typeof useRelay>
  dark: boolean
  invite: string
  clearInvite?: () => void
  offline: boolean
  lang: Language
  setLang: (lang: Language) => void
}) {
  const { group, join, leave, submit, note, status, saved, age, splits } = relay
  const { active, riding, fix, track, fixes, error, toggle, testDrive } = useGPS()
  // The test ride never mixes with a real group: it has one made-up report of its own.
  const [rideAt] = useState(Date.now)
  const spots: Hazard[] = riding
    ? [{ ...testRide.hazard, confirmed: true, last: rideAt }]
    : relay.spots
  const [transfer, write] = useState<{ room: string; vote: Vote }>()
  const [snapshot, capture] = useState<{ message: string; position: GeolocationPosition }>()
  const [segment, target] = useState<number>()
  const [code, input] = useState(invite === group?.room ? '' : invite)
  const [panel, show] = useState(invite && invite !== group?.room ? 'Join group' : '')
  const [joining, wait] = useState(false)
  // Keep a pasted group's private ID on the intended relay.
  const roomCode = invitation(code)
  const validInvite =
    roomCode &&
    [
      roomCode,
      `#ride=${roomCode}`,
      `${location.origin + location.pathname}#ride=${roomCode}`,
    ].includes(code.trim())
  const [selection, select] = useState<Hazard>()
  const selected = spots.find((s) => s.key === selection?.key)
  useEffect(() => {
    if (invite) clearInvite?.()
  }, [clearInvite, invite])
  const net = useNetwork()
  const fresh = active && current(fix, Date.now()) ? fix : undefined
  const interrupted = fresh && Date.now() - fresh.timestamp > gapMs
  const coords = fresh?.coords
  const speed = coords?.speed
  const match = coords && project(coords.latitude, coords.longitude)
  const onRoad = match && coords && coords.accuracy <= 50 && match.offset <= 80 ? match : undefined
  // One shared decision, evaluated now and again when a report is filed.
  const motion = motionState(fixes, Date.now())
  const stopped = motion.canReport && !riding
  const stillNow = () => !riding && motionState(fixes, Date.now()).canReport
  const here = onRoad && Math.min(Math.ceil(lengthM / 50) - 1, Math.floor(onRoad.m / 50))
  // The direction deadline is shorter than the existing 30 s parked
  // reporting window. An explicit GPS error removes the fix entirely.
  const blocked = riding
    ? 'Reports are locked during the test ride.'
    : !onRoad
    ? 'GPS on the pilot route is required.'
    : !stopped
      ? motion.state === 'STOP_CANDIDATE'
        ? `${motion.reason} · ${Math.ceil(motion.remainingMs / 1000)} s`
        : motion.state === 'MOVING'
          ? 'Stop safely before reporting.'
          : `${motion.reason}. Reporting is locked until a stop is confirmed.`
      : ''
  const reportWarning =
    segment !== here && onRoad ? 'Your segment changed. Close and start a new report.' : blocked
  const pin = coords && `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`
  const body =
    fresh && coords
      ? 'My location at ' +
        time(fresh.timestamp) +
        ' IST (±' +
        Math.ceil(coords.accuracy) +
        ' m): ' +
        pin +
        ' https://maps.google.com/?q=' +
        pin?.replace(' ', '')
      : ''
  const link = group ? `${location.origin + location.pathname}#ride=${group.room}` : ''
  const places = hospitals
    .map((h) => ({
      ...h,
      gap:
        match && match.offset < 10000 && coords && coords.accuracy <= 100
          ? distance(match.point, h.site)
          : null,
    }))
    .sort((a, b) => (a.gap ?? 0) - (b.gap ?? 0))
  const message =
    error ||
    (fix && !fresh
      ? 'GPS reading expired. Waiting for a new fix.'
      : interrupted
        ? 'GPS delayed. Warnings paused until the next fix.'
        : !coords
          ? active
            ? 'Finding your position…'
            : 'Start while parked. Your location stays on this phone.'
          : coords.accuracy > 50
            ? 'Low accuracy. Reports need a fix within ±50 m.'
            : !onRoad
              ? 'Outside the NH 16 pilot corridor. Group reports are disabled.'
              : `${sector(onRoad.m)} · ${range(onRoad.m)} from Baramunda`)
  const warning =
    !interrupted && onRoad && coords ? prioritize(spots, track, Date.now()) : undefined
  const dir = warning?.dir
  const closest = warning?.ahead ?? warning?.nearby
  const voice = useLiveVoice(
    lang,
    active,
    {
      fixAt: track.at(-1)?.t ?? null,
      offRoad: !!match && !!coords && coords.accuracy <= 50 && match.offset > 80,
      dir: dir ?? 0,
      speed: speedOf(speed),
      m: warning?.m ?? 0,
      ahead: warning?.ahead,
      reportsAge: riding || !group ? null : age,
    },
    now,
  )
  const close = () => {
    show('')
    select(undefined)
    capture(undefined)
    write(undefined)
    target(undefined)
    input('')
  }
  async function enterGroup(room?: string) {
    if (joining) return
    wait(true)
    try {
      if (await join(room)) {
        if (room) close()
        else show('Invite riders')
      }
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <div className="workspace live">
        <section className="mapStage" aria-label="Phone map">
          {' '}
          <MapView
            live
            dark={dark}
            located={!!onRoad}
            m={onRoad?.m ?? 0}
            spots={spots}
            select={(s) => {
              select(s)
              show(s.kind)
            }}
          />
        </section>
        <aside className="side">
          <div className="sideContent">
            <div className="trip">
              <div className="kicker">
                <Navigation />
                Live ride
              </div>
              <h1 className="journey">Bhubaneswar, Odisha</h1>
              <p>
                NH 16 <i /> Baramunda to Vani Vihar
              </p>
            </div>
            {closest && warning && onRoad && (
              <div className="notice liveAlert">
                <TriangleAlert />
                <div>
                  <b>
                    {closest.kind} ·{' '}
                    {warning.ahead
                      ? `About ${Math.round(Math.abs(closest.m - warning.m) / 10) * 10} m ahead`
                      : Math.abs(closest.m - warning.m) <= warning.margin
                        ? 'In your area'
                        : 'Within 500 m'}
                  </b>
                  <small>
                    {dir ? `Toward ${dir > 0 ? 'Vani Vihar' : 'Baramunda'}` : 'Direction uncertain'}{' '}
                    · {closest.count} group reports · {time(closest.last)} IST
                  </small>
                  {warning.ahead && warning.nearby && (
                    <small>Also in your area · {warning.nearby.kind}</small>
                  )}
                </div>
              </div>
            )}
            {simulatedGps() && (
              <p className="notice testMode" role="note">
                <b>Test location · simulated parked phone.</b> Not real GPS. Fixed test coordinates
                on NH 16, 2.8 km from Baramunda.
              </p>
            )}
            <div className="locationRow between">
              <div>
                <h3>{pin || (active ? 'Locating phone…' : 'Use phone GPS')}</h3>
                <p role="status">{message}</p>
              </div>
              <button type="button" className={`btn ${active ? '' : 'dark'}`} onClick={toggle}>
                {active ? <Square /> : <LocateFixed />}
                {active ? 'Stop GPS' : 'Start GPS'}
              </button>
            </div>
            {riding && (
              <p className="notice testMode" role="note">
                <span>
                  <b>Test ride · made-up position and report.</b> It runs through the same code as a
                  real phone. Nothing is sent. The GPS is cut for 12 seconds on purpose.
                </span>
              </p>
            )}
            <Jolts
              active={active}
              kph={typeof speed === 'number' && speed >= 0 ? speed * 3.6 : null}
              fixes={fixes}
              now={now}
              canFile={!!group && !!onRoad && stopped && current(fix, Date.now())}
              stillNow={stillNow}
              why={
                !group
                  ? 'Join or create a group to file a bump.'
                  : blocked || 'Stop safely and wait for a fresh GPS fix to file a bump.'
              }
              file={submit}
            />
            <section className="liveBox">
              {active && (
                <>
                  <div className="between">
                    <h2 className="row">My phone</h2>
                    <span className={`status ${!fresh || interrupted ? 'idle' : ''}`}>
                      <i />
                      {interrupted
                        ? 'Last known position'
                        : fresh
                          ? 'GPS active'
                          : active
                            ? 'Searching'
                            : 'GPS off'}
                    </span>
                  </div>
                  <div className="stats">
                    <div>
                      <span>Speed</span>
                      <b>{speedOf(speed) == null ? '—' : Math.round((speed ?? 0) * 3.6)}</b> km/h
                    </div>
                    <div>
                      <span>Accuracy</span>
                      <b>{coords ? `±${Math.ceil(coords.accuracy)}` : '—'}</b> m
                    </div>
                    <div>
                      <span>Motion</span>
                      <b className="motionState" data-state={motion.state}>
                        {motion.state === 'STOPPED'
                          ? 'Stopped'
                          : motion.state === 'STOP_CANDIDATE'
                            ? 'Confirming'
                            : motion.state === 'MOVING'
                              ? 'Moving'
                              : motion.state === 'STALE'
                                ? 'Stale'
                                : 'Unknown'}
                      </b>
                    </div>
                    <div>
                      <span>Fix age</span>
                      <b>{fresh ? Math.max(0, Math.floor((now - fresh.timestamp) / 1000)) : '—'}</b>{' '}
                      s
                    </div>
                  </div>
                </>
              )}
              <button
                type="button"
                className={active ? 'btn wide' : 'quickShare'}
                disabled={!fresh || riding}
                onClick={() => {
                  if (!current(fresh, Date.now())) return
                  capture({ message: body, position: fresh })
                  show('Share location')
                }}
              >
                <MessageSquare />
                Share location by SMS or QR
              </button>
              <hr />
              <div className="between">
                <h2 className="row">
                  <Users />
                  Rider group
                </h2>
                {group && (
                  <span className={`status ${status === 'Connected' ? '' : 'idle'}`}>{status}</span>
                )}
              </div>
              {!group ? (
                <>
                  <p>
                    Share hazards across networks. Invite riders with a private link or QR code.
                  </p>
                  <div className="row equal">
                    <button
                      type="button"
                      className="btn dark"
                      disabled={joining}
                      onClick={() => enterGroup()}
                    >
                      <Plus />
                      Create group
                    </button>
                    <button
                      type="button"
                      disabled={joining}
                      className="btn"
                      onClick={() => show('Join group')}
                    >
                      Join group
                    </button>
                  </div>
                  {note && <p role="status">{note}</p>}
                </>
              ) : (
                <>
                  <div className="between">
                    <button type="button" className="link" onClick={() => show('Invite riders')}>
                      <Share2 /> Invite riders
                    </button>
                    <button type="button" className="link" onClick={() => show('Leave group')}>
                      Leave group
                    </button>
                  </div>
                  <button
                    type="button"
                    className="btn dark wide"
                    disabled={!onRoad || !stopped}
                    onClick={() => {
                      if (!stillNow()) return
                      target(here)
                      show('Share a hazard')
                    }}
                  >
                    <Plus />
                    Report at my location
                  </button>
                  <small role="status">
                    {blocked ||
                      note ||
                      (motion.positionOnly
                        ? 'Speed unknown. Stop confirmed from position alone.'
                        : 'Share a 50 m segment only.')}{' '}
                    · {group.queue.length} queued
                    {note && blocked && <> · {note}</>}
                  </small>
                  {age !== null && age > 60000 && (
                    <small role="status" className="staleNote">
                      Group data is {Math.round(age / 60000)} min old. Spots older than 15 min have
                      been dropped; reconnect to refresh.
                    </small>
                  )}
                  {splits.map((x) => (
                    <small key={`${x.kind}-${x.segments[0]}`} className="splitNote">
                      Possible single {x.kind.toLowerCase()} on a segment edge near{' '}
                      {((x.segments[1] * 50) / 1000).toFixed(2)} km: {x.reports} reports split across
                      two segments. Not confirmed.
                    </small>
                  ))}
                  <div className="between">
                    <button type="button" className="link" onClick={() => show('Receive report')}>
                      Receive report
                    </button>
                    {group.queue.length > 0 && (
                      <button type="button" className="link" onClick={() => show('Offline queue')}>
                        Forward offline report <ArrowRight />
                      </button>
                    )}
                  </div>
                  {!saved && <p role="alert">Storage unavailable. Keep this page open.</p>}
                </>
              )}
            </section>{' '}
            <LiveVoice
              voice={voice}
              lang={lang}
              setLang={setLang}
              locked={motion.state === 'MOVING' && !riding}
              canWarn={!!group}
              riding={riding}
              ride={
                active
                  ? undefined
                  : () => {
                      voice.start()
                      testDrive()
                    }
              }
            />
            <div className="liveBottom">
              {group && (
                <section className="log">
                  <div className="between logTitle">
                    <h2>Group reports</h2>
                    <span>Last 15 min</span>
                  </div>
                  {spots.map((s) => (
                    <button
                      type="button"
                      className="deskRow"
                      key={s.key}
                      onClick={() => {
                        select(s)
                        show(s.kind)
                      }}
                    >
                      <TriangleAlert />
                      <span>
                        {s.kind}
                        <small>
                          {sector(s.m)} · {range(s.m)} from start
                        </small>
                      </span>
                      <em className={s.confirmed ? '' : 'gray'}>
                        {s.count} {s.count === 1 ? 'report' : 'reports'}
                      </em>
                      <ArrowRight />
                    </button>
                  ))}
                  {!spots.length && <p>No current reports in this group.</p>}
                  <p>
                    A warning appears when three browser profiles report the same hazard in one 50 m
                    segment. Reports are unverified.
                  </p>
                </section>
              )}
              <section className="log">
                <div className="between logTitle">
                  <h2 className="row">
                    <Hospital />
                    Mapped hospitals
                  </h2>
                  <button type="button" className="link" onClick={() => show('Mapped hospitals')}>
                    View all <ArrowRight />
                  </button>
                </div>
                <small>
                  © OpenStreetMap · {places[0].gap !== null ? 'Straight-line distances · ' : ''}
                  Availability unknown
                </small>
                {places.slice(0, 3).map((h) => (
                  <a
                    className="hospital"
                    href={osmLink(h.site)}
                    key={h.name}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {h.name}
                    <span>
                      {h.gap !== null && range(h.gap)} <ArrowUpRight />
                    </span>
                  </a>
                ))}
              </section>
            </div>
          </div>{' '}
          <div className="networkDetail">
            <Signal />
            <span>
              {offline
                ? 'Offline'
                : net
                  ? `${net} equivalent · browser estimate`
                  : 'Network estimate unavailable'}
              <small>
                {group?.last ? `Last sync ${time(group.last)} IST` : 'Use only while parked'} ·
                India emergency 112
              </small>
            </span>
          </div>
        </aside>
      </div>{' '}
      {panel && (
        <Modal title={panel} close={close}>
          {panel === 'Offline queue' && group ? (
            <>
              <p>Choose a report to pass to another group member who has data.</p>
              {group.queue.map((v) => (
                <button
                  key={[v.at, v.source, v.segment, v.kind].join('-')}
                  type="button"
                  className="btn wide"
                  onClick={() => {
                    write({ room: group.room, vote: v })
                    show('Forward report')
                  }}
                >
                  {v.kind} · {v.segment * 50} m · {time(v.at)} <ArrowRight />
                </button>
              ))}
              {!group.queue.length && <p>Queue empty</p>}
            </>
          ) : panel === 'Forward report' ? (
            group &&
            transfer &&
            transfer.room === group.room &&
            voteFresh(transfer.vote.at, now) ? (
              <Forward room={group.room} device={group.device} vote={transfer.vote} />
            ) : (
              <p role="status">This report expired or is no longer available.</p>
            )
          ) : panel === 'Receive report' && group ? (
            <Receive
              now={now}
              room={group.room}
              add={(v) => {
                relay.enqueue(v)
                close()
              }}
            />
          ) : panel === 'Join group' && group ? (
            <p>
              You already belong to a different group. To switch, close this message, leave your
              current group and open the new invitation again.
            </p>
          ) : panel === 'Join group' ? (
            <>
              <p>Paste the private link from another rider. Only join people you trust.</p>
              <textarea
                aria-label="Group link"
                value={code}
                onChange={(e) => input(e.target.value)}
              />
              <button
                type="button"
                className="btn dark wide"
                disabled={joining || !validInvite}
                onClick={() => enterGroup(roomCode)}
              >
                Join this group
              </button>
              {code.trim() && !validInvite && (
                <p role="alert">
                  Use an invitation from this site or paste the private group code.
                </p>
              )}
              {note && <p role="alert">{note}</p>}
            </>
          ) : panel === 'Leave group' ? (
            <>
              <p>
                Leaving removes your invite and {group?.queue.length} queued reports from this
                phone. Reports already shared expire after 15 minutes.
              </p>
              <button
                type="button"
                className="btn dark wide"
                onClick={() => {
                  leave()
                  close()
                }}
              >
                Leave and clear
              </button>
            </>
          ) : panel === 'Mapped hospitals' ? (
            <>
              <p>
                OpenStreetMap, December 2026. Verify services directly. For emergencies in India
                call 112.
              </p>
              {places.map((h) => (
                <a
                  className="hospital"
                  href={osmLink(h.site)}
                  key={h.name}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span>
                    {h.name}
                    <small>{coordinates(h.site)}</small>
                  </span>
                  <ArrowUpRight />
                </a>
              ))}
            </>
          ) : panel === 'Share a hazard' ? (
            <>
              <p>
                Only report while parked. Share the current 50 m segment, time, hazard and a random
                browser ID with the group server. Reports retry for up to 15 minutes.
              </p>
              {interrupted && !reportWarning && fresh && (
                <p role="status">
                  Last fix {Math.max(0, Math.floor((now - fresh.timestamp) / 1000))} s ago. Report
                  only if you are still parked in this segment.
                </p>
              )}
              {reportWarning && <p role="alert">{reportWarning}</p>}
              {kinds.map((kind) => (
                <button
                  type="button"
                  className="btn wide"
                  key={kind}
                  disabled={!!reportWarning}
                  onClick={() => {
                    // Re-check at the moment of filing, not only when the dialog opened.
                    if (!reportWarning && onRoad && current(fix, Date.now()) && stillNow()) {
                      submit(kind, onRoad.m)
                      close()
                    }
                  }}
                >
                  {kind}
                  <ArrowRight />
                </button>
              ))}
            </>
          ) : selected ? (
            <>
              <p>
                {sector(selected.m)} · {selected.m} m from Baramunda · {selected.count} reports
              </p>
              <p>
                Latest report at {time(selected.last)} IST. This is a rider observation. Verify
                local conditions.
              </p>
            </>
          ) : panel === 'Invite riders' && group ? (
            <Share value={link} invite />
          ) : panel === 'Share location' ? (
            fresh && snapshot && current(snapshot.position, Date.now()) ? (
              <Share value={snapshot.message} invite={false} />
            ) : (
              <p role="status">Location expired. Close and share again with a fresh GPS fix.</p>
            )
          ) : (
            <p role="status">This report is no longer available.</p>
          )}
        </Modal>
      )}
    </>
  )
}
function Forward({ room, device, vote }: { room: string; device: string; vote: Vote }) {
  const [code, set] = useState<string | null>()
  useEffect(() => {
    let live = true
    packVote(room, device, vote).then(
      (value) => {
        if (live) set(value)
      },
      () => {
        if (live) set(null)
      },
    )
    return () => {
      live = false
    }
  }, [room, device, vote])
  if (code === null)
    return <p role="alert">Could not sign this report. Check that the site uses HTTPS.</p>
  if (!code) return <p role="status">Preparing report…</p>
  return <Share value={code} invite={false} forwarding />
}

function Share({
  value,
  invite,
  forwarding,
}: {
  value: string
  invite: boolean
  forwarding?: boolean
}) {
  return (
    <>
      <div className="shareQR">
        <QRCodeSVG size={176} value={value} marginSize={3} />
      </div>
      <p>
        {forwarding
          ? 'Share this code with your group by SMS or QR. Ask another rider to paste it in Receive report. It expires 15 minutes after the observation.'
          : invite
            ? 'Anyone with this link can read and add reports. Connect to the same server on each phone.'
            : 'This shares one exact GPS reading. The QR works offline and disappears 30 seconds after the reading.'}
      </p>
      <textarea
        readOnly
        aria-label={forwarding ? 'Report code' : invite ? 'Private group link' : 'Location message'}
        value={value}
      />
      <div className="row">
        <CopyText text={value} />
        <a
          className="btn dark"
          href={
            'sms:' +
            (/iPad|iPhone/.test(navigator.userAgent) ? '&' : '?') +
            'body=' +
            encodeURIComponent(value)
          }
        >
          <MessageSquare />
          Open SMS draft
        </a>
      </div>
      <small>
        Choose the recipient and SIM in your phone’s messaging app. Check the draft before sending.
        Carrier charges may apply.
      </small>
    </>
  )
}

function Receive({ room, add, now }: { room: string; add: (v: Vote) => void; now: number }) {
  const [raw, change] = useState('')
  const [verified, check] = useState<Vote | null>()
  const vote = verified && !voteFresh(verified.at, now) ? null : verified
  useEffect(() => {
    let current = true
    check(undefined)
    if (raw)
      readVote(room, raw, Date.now())
        .catch(() => null)
        .then((v) => {
          if (current) check(v)
        })
    return () => {
      current = false
    }
  }, [room, raw])
  return (
    <>
      <p>Paste the RR1 code from an SMS or scanned QR. Forwarding preserves the original vote.</p>
      <textarea
        maxLength={160}
        aria-label="Received report code"
        value={raw}
        onChange={(e) => change(e.target.value)}
      />
      {vote === null && <p role="alert">Expired, invalid or from another group.</p>}
      {vote && (
        <p>
          {vote.kind} · {vote.segment * 50}–{vote.segment * 50 + 50} m from Baramunda ·{' '}
          {time(vote.at)} IST
        </p>
      )}
      <button
        type="button"
        disabled={!vote}
        className="btn dark wide"
        onClick={() => {
          if (vote && voteFresh(vote.at, Date.now())) add(vote)
        }}
      >
        Relay to group
      </button>
    </>
  )
}

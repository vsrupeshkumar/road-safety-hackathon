import { packVote, readVote, type Vote } from './transfer.ts'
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
import { MapView } from './Map.tsx'
import { Modal, time } from './Panels.tsx'
import { kinds, type Hazard } from './engine.ts'
import { sector, range, project, distance, coordinates, osmLink, hospitals } from './route.ts'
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
function useGPS() {
  const [active, start] = useState(false)
  const [fix, update] = useState<GeolocationPosition>()
  const [error, fail] = useState('')
  useEffect(() => {
    if (!active) return
    if (!navigator.geolocation) {
      fail('GPS requires HTTPS and location access.')
      start(false)
      return
    }
    let live = true
    const id = navigator.geolocation.watchPosition(
      (p) => {
        if (!live) return
        fail('')
        update(p)
      },
      (e) => {
        if (!live) return
        update(undefined)
        if (e.code === 1) {
          fail('Location blocked. Allow location in site settings and try again.')
          start(false)
        } else fail('Waiting for a GPS fix. Move to an open area when safe.')
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
    )
    return () => {
      live = false
      navigator.geolocation.clearWatch(id)
    }
  }, [active])
  function toggle() {
    update(undefined)
    fail('')
    start(!active)
  }
  return { active, fix, error, toggle }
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
      {status ? <Check /> : <Copy />}
      {status || 'Copy'}
    </button>
  )
}
export function Live({
  now,
  relay,
  dark,
  invite,
  offline,
}: {
  now: number
  relay: ReturnType<typeof useRelay>
  dark: boolean
  invite: string
  offline: boolean
}) {
  const { group, join, leave, submit, spots, note, status, saved } = relay
  const { active, fix, error, toggle } = useGPS()
  const [transfer, write] = useState('')
  const [code, input] = useState(invite)
  const [panel, show] = useState(invite && !group ? 'Join group' : '')
  const [selected, select] = useState<Hazard>()
  const net = useNetwork()
  const fresh = fix && now - fix.timestamp < 30000 && now >= fix.timestamp - 3000 ? fix : undefined
  const coords = fresh?.coords
  const speed = coords?.speed
  const match = coords && project(coords.latitude, coords.longitude)
  const onRoad = match && coords && coords.accuracy <= 50 && match.offset <= 80 ? match : undefined
  const stopped = typeof speed !== 'number' || speed <= 1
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
      : !coords
        ? active
          ? 'Finding your position…'
          : 'Start while parked. Your location stays on this phone.'
        : coords.accuracy > 50
          ? 'Low accuracy. Reports need a fix within ±50 m.'
          : !onRoad
            ? 'Outside the NH 16 pilot corridor. Group reports are disabled.'
            : `${sector(onRoad.m)} · ${range(onRoad.m)} from Baramunda`)
  const closest =
    onRoad &&
    spots
      .filter((s) => s.confirmed)
      .sort((a, b) => Math.abs(a.m - onRoad.m) - Math.abs(b.m - onRoad.m))[0]
  const close = () => {
    show('')
    select(undefined)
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
            {closest && onRoad && (
              <div className="notice liveAlert">
                <TriangleAlert />
                <div>
                  <b>
                    {closest.kind} ·{' '}
                    {Math.abs(closest.m - onRoad.m) < 50
                      ? 'In your area'
                      : `${range(Math.abs(closest.m - onRoad.m))} toward ${closest.m > onRoad.m ? 'Vani Vihar' : 'Baramunda'}`}
                  </b>
                  <small>
                    {closest.count} group reports · Both directions · {time(closest.last)} IST
                  </small>
                </div>
              </div>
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
            <section className="liveBox">
              {active && (
                <>
                  <div className="between">
                    <h2 className="row">My phone</h2>
                    <span className={`status ${!fresh ? 'idle' : ''}`}>
                      <i />
                      {fresh ? 'GPS active' : active ? 'Searching' : 'GPS off'}
                    </span>
                  </div>
                  <div className="stats">
                    <div>
                      <span>Speed</span>
                      <b>{speed == null ? '—' : Math.round(speed * 3.6)}</b> km/h
                    </div>
                    <div>
                      <span>Accuracy</span>
                      <b>{coords ? `±${Math.ceil(coords.accuracy)}` : '—'}</b> m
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
                disabled={!fresh}
                onClick={() => show('Share location')}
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
                      onClick={async () => {
                        await join()
                        show('Invite riders')
                      }}
                    >
                      <Plus />
                      Create group
                    </button>
                    <button type="button" className="btn" onClick={() => show('Join group')}>
                      Join group
                    </button>
                  </div>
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
                    onClick={() => show('Share a hazard')}
                  >
                    <Plus />
                    Report at my location
                  </button>
                  <small role="status">
                    {note ||
                      (!onRoad
                        ? 'GPS on the pilot route is required.'
                        : !stopped
                          ? 'Stop safely before reporting.'
                          : 'Share a 50 m segment only.')}{' '}
                    · {group.queue.length} queued
                  </small>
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
                  key={[v.at, v.source, v.kind].join('-')}
                  type="button"
                  className="btn wide"
                  onClick={async () => {
                    write(await packVote(group.room, group.device, v))
                    show('Forward report')
                  }}
                >
                  {v.kind} · {v.segment * 50} m · {time(v.at)} <ArrowRight />
                </button>
              ))}
              {!group.queue.length && <p>Queue empty</p>}
            </>
          ) : panel === 'Forward report' ? (
            <Share value={transfer} invite={false} forwarding />
          ) : panel === 'Receive report' && group ? (
            <Receive
              room={group.room}
              add={(v) => {
                relay.enqueue(v)
                close()
              }}
            />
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
                disabled={!invitation(code)}
                onClick={() => {
                  join(invitation(code))
                  close()
                }}
              >
                Join this group
              </button>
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
                  input('')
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
              {kinds.map((kind) => (
                <button
                  type="button"
                  className="btn wide"
                  key={kind}
                  disabled={!onRoad || !stopped}
                  onClick={() => {
                    if (onRoad && fix && Date.now() - fix.timestamp < 30000) {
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
          ) : (
            <Share
              value={panel === 'Invite riders' ? link : body}
              invite={panel === 'Invite riders'}
            />
          )}
        </Modal>
      )}
    </>
  )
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
  if (!value) return <p>Location expired. Wait for a current GPS fix.</p>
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
            : 'This shares your exact GPS reading. A QR works without mobile data.'}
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

function Receive({ room, add }: { room: string; add: (v: Vote) => void }) {
  const [raw, change] = useState('')
  const [vote, check] = useState<Vote | null>()
  useEffect(() => {
    let current = true
    check(undefined)
    if (raw)
      readVote(room, raw, Date.now()).then((v) => {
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
          if (vote) add(vote)
        }}
      >
        Relay to group
      </button>
    </>
  )
}

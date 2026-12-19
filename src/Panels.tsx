import { BrakeTest } from './BrakeTest.tsx'
import { riderText, type Language } from './preferences.ts'
import { type ReactNode, useRef, useState, useEffect } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  X,
  Motorbike,
  TriangleAlert,
  ShieldCheck,
  Ambulance,
  Hospital,
  CloudCheck,
  WifiOff,
  Copy,
  Check,
  Clock3,
  CloudRain,
  Sun,
  ArrowRight,
  MapPin,
  ChartSpline,
  Users,
  Plus,
} from 'lucide-react'
import {
  type Ride,
  type Action,
  type Hazard,
  type Case,
  forecast,
  response,
  kinds,
  type Kind,
  stopping,
  reactionSeconds,
  deceleration,
  checkMs,
} from './engine.ts'
import { sector, location, km, hazardDistance, range, lengthM } from './route.ts'
export const time = (at: number) =>
  new Date(at).toLocaleTimeString('en-GB', { hour12: false, timeZone: 'Asia/Kolkata' })
export function Modal({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close?: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close?.()
      }}
      onPointerDown={(e) => {
        if (e.target === ref.current) close?.()
      }}
    >
      <div className="sheet">
        <div className="between sheetHead">
          <h2>{title}</h2>
          {close && (
            <button type="button" className="icon" aria-label="Close" onClick={close}>
              <X />
            </button>
          )}
        </div>
        {children}
      </div>
    </dialog>
  )
}
type Send = (a: Action) => void
export function CheckIn({
  ride,
  send,
  now,
  lang,
}: {
  ride: Ride
  send: Send
  now: number
  lang: Language
}) {
  const t = riderText[lang]
  const p = ride.check
  if (!p) return null
  const remaining = Math.min(12, Math.max(0, Math.ceil((p.at + checkMs - now) / 1000)))
  return (
    <Modal title="Possible crash detected">
      <div className="checkIn" lang={lang}>
        <span
          className="count"
          style={{ background: `conic-gradient(#fa633e ${remaining * 30}deg,#f3eae7 0deg)` }}
        >
          <b>{remaining}s</b>
        </span>
        <h3>{t.check}</h3>
        <p>
          {p.g} g impact · {p.lean}° lean · Motion stopped
        </p>
        <p>{t.prepare}</p>
        <button type="button" className="btn lime wide" onClick={() => send({ type: 'ok' })}>
          <ShieldCheck /> {t.ok}
        </button>
        <small>{t.drill}</small>
      </div>
    </Modal>
  )
}
export function Receipt({
  item,
  offline,
  rejected,
}: {
  item: Case
  offline: boolean
  rejected: boolean
}) {
  const [copied, copy] = useState(false)
  const [fallback, show] = useState(false)
  const p = item.packet
  const { unit, centre } = response(p)
  const summary = [
    'ROADRELAY DRILL ONLY',
    'No help dispatched',
    `NH 16, ${sector(p.m)}, Bhubaneswar`,
    location(p.m),
    `Time ${new Date(p.at).toISOString()}`,
    'Rider unresponsive for 12 s',
    `${p.g} g / ${p.lean} deg`,
    `ID ${p.id}`,
  ].join('\n')
  return (
    <>
      <div className="notice danger">
        <TriangleAlert />
        <div>
          <strong>Drill only · No help dispatched</strong>
          <p>In a real emergency in India, call 112. An offline QR code cannot call for help.</p>
        </div>
      </div>
      <div className="qr">
        <QRCodeSVG value={summary} size={132} marginSize={1} title="Offline drill summary" />
        <div>
          <strong>NH 16 · {sector(p.m)}</strong>
          <p>
            {location(p.m)}
            <br />
            {time(p.at)} IST · {p.g} g · {p.lean}° lean
          </p>
          <button
            type="button"
            className="link"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(summary)
                copy(true)
              } catch {
                show(true)
              }
            }}
          >
            {copied ? <Check /> : <Copy />}
            {copied ? 'Copied' : 'Copy details'}
          </button>
        </div>
      </div>
      {fallback && (
        <textarea
          aria-label="Handoff details"
          readOnly
          value={summary}
          onFocus={(e) => e.target.select()}
        />
      )}
      <p>Scan to read the handoff without data. An unanswered check triggered this record.</p>
      <div className="facts">
        <div>
          <Ambulance /> Simulated response{' '}
          <b>{unit ? `${unit.name} · ~${Math.ceil(unit.eta)} min` : 'No free unit'}</b>
        </div>
        <div>
          <Hospital /> Modelled bed <b>{centre?.name || 'No bed available'}</b>
        </div>
        <div>
          {item.received ? <CloudCheck /> : <WifiOff />} Demo sync{' '}
          <b>
            {item.received
              ? 'Acknowledged'
              : rejected
                ? 'Rejected by server'
                : offline
                  ? 'Queued offline'
                  : 'Pending receipt'}
          </b>
        </div>
      </div>
      <small>
        Fictional units and beds. ETA uses straight-line distance × 1.4 at 30 km/h. No live routing.
      </small>
    </>
  )
}
export function Forecast({ ride: r, send, now }: { ride: Ride; send: Send; now: number }) {
  const { ahead, stop, tyre, psi, margin } = forecast(r, now)
  const h = ahead[0]
  const [chosen, adjust] = useState(30)
  const target = Math.max(15, Math.min(chosen, r.speed - 1))
  const slower = stopping(target, r.wet)
  return (
    <div className="forecastGrid">
      <div className="forecastMain">
        <fieldset className="seg" aria-label="Road surface">
          {[false, true].map((wet) => (
            <button
              type="button"
              key={String(wet)}
              onClick={() => {
                if (r.wet !== wet) send({ type: 'surface' })
              }}
              aria-pressed={r.wet === wet}
            >
              {wet ? <CloudRain /> : <Sun />}
              {wet ? 'Wet road' : 'Dry road'}
            </button>
          ))}
        </fieldset>
        {r.speed > 0 ? (
          <BrakeTest
            key={[r.speed, r.wet, target].join('-')}
            speed={r.speed}
            wet={r.wet}
            target={target}
          />
        ) : (
          <div className="hold">
            <Motorbike />
            {r.m === lengthM ? 'Ride complete' : 'Stopped for inspection'}
          </div>
        )}
        {r.speed > 15 && target < r.speed && target >= 15 && (
          <>
            <label className="compare">
              Compare at {target} km/h{' '}
              <input
                aria-label="Comparison speed"
                type="range"
                min="15"
                max={r.speed - 1}
                value={target}
                onChange={(e) => adjust(Number(e.target.value))}
              />
            </label>
            <button
              type="button"
              className="btn dark wide"
              onClick={() => send({ type: 'reduce', speed: target })}
            >
              Simulate {target} km/h · Save {stop - slower} m <ArrowRight />
            </button>
          </>
        )}
        <p className="assumption">
          Model only. Assumes a {reactionSeconds} s reaction and {deceleration(r.wet)} m/s²
          deceleration. Actual stopping distance varies.
        </p>
      </div>
      <aside className="forecastNotes">
        <h3>Road ahead</h3>
        {h ? (
          <>
            <div className="forecastKind">
              <TriangleAlert />
              {h.kind} · {hazardDistance(h.m - r.m)}
            </div>
            <p>
              {sector(h.m)} · {h.count} reports
            </p>
          </>
        ) : (
          <p>No confirmed hazards ahead.</p>
        )}
        {margin !== null && r.speed > 0 && (
          <div className="marginStats" data-short={margin < 0}>
            <b>{Math.abs(margin)} m</b>
            <span>
              {margin >= 0 ? 'stopping margin' : 'shortfall'} at {r.speed} km/h
            </span>
          </div>
        )}
        <hr />
        <h3>Tyre pressure outlook</h3>
        <p>Last three readings, 100 m apart</p>
        <div className="samples">
          <ChartSpline />
          {psi.map((v) => v.toFixed(1)).join('  →  ')} psi
        </div>
        <p>
          {!tyre
            ? 'Unreliable sensor trend'
            : tyre.risk
              ? `At this rate, pressure reaches the demo limit of 25 psi in ${range(tyre.distance)} near ${sector(r.m + tyre.distance)}.`
              : `Pressure stays above the model limit of 25 psi for the remaining ${km(lengthM - r.m)}.`}
        </p>
        {r.m < lengthM &&
          (r.speed === 0 ? (
            <button
              type="button"
              className="btn dark wide"
              onClick={() => send({ type: 'resume' })}
            >
              Simulate inspection &amp; repair
            </button>
          ) : r.leakAt === null ? (
            <button type="button" className="btn wide" onClick={() => send({ type: 'leak' })}>
              Simulate a slow leak
            </button>
          ) : (
            <button type="button" className="btn dark wide" onClick={() => send({ type: 'stop' })}>
              Stop for inspection
            </button>
          ))}
      </aside>
    </div>
  )
}
export function HazardInfo({
  h,
  ride,
  send,
  close,
  approach,
}: {
  approach?: () => void
  h: Hazard
  ride: Ride
  send: Send
  close: () => void
}) {
  const next = Array.from({ length: 99 }, (_, i) => i + 1).find(
    (id) =>
      !ride.reports.some(
        (r) => r.rider === id && Math.floor(r.m / 50) === Math.floor(h.m / 50) && r.kind === h.kind,
      ),
  )
  return (
    <>
      <div className="notice">
        <TriangleAlert />
        <div>
          <strong>{h.confirmed ? 'Confirmed by riders' : 'Awaiting corroboration'}</strong>
          <p>
            {h.m > Math.round(ride.m)
              ? `${hazardDistance(h.m - ride.m)} ahead`
              : 'At or behind rider'}{' '}
            · {sector(h.m)}
          </p>
        </div>
      </div>
      <div className="facts">
        <div>
          <MapPin /> Route position <b>{km(h.m)} · NH 16</b>
        </div>
        <div>
          <Users /> Distinct riders <b>{h.count} of 3 required</b>
        </div>
        <div>
          <Clock3 /> Last evidence <b>{time(h.last)} IST</b>
        </div>
      </div>
      <p>
        Three riders must report the same hazard in this 50 m stretch within 15 minutes. A warning
        expires one hour after the last corroboration.
      </p>
      {approach && (
        <button className="btn dark wide" type="button" onClick={approach}>
          Review approach in 3D <ArrowRight />
        </button>
      )}
      {!h.confirmed && next && (
        <button
          type="button"
          className="btn lime wide"
          onClick={() =>
            send({ type: 'report', report: { at: Date.now(), m: h.m, rider: next, kind: h.kind } })
          }
        >
          <Plus /> Simulate another rider
        </button>
      )}
      <button
        type="button"
        className="btn wide"
        onClick={() => {
          send({ type: 'resolve', key: h.key })
          close()
        }}
      >
        <Check /> Mark cleared locally
      </button>
    </>
  )
}
export function ReportForm({
  ride,
  send,
  close,
}: {
  ride: Ride
  send: (a: Action) => Ride
  close: () => void
}) {
  const [kind, set] = useState<Kind>('Pothole')
  const [error, setError] = useState('')
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        const next = send({
          type: 'report',
          report: { kind, m: Number(fd.get('m')), at: Date.now(), rider: Number(fd.get('rider')) },
        })
        if (next.reports === ride.reports)
          setError('Report could not be added. Check for a duplicate or clear older hazards.')
        else close()
      }}
    >
      {error && <p role="alert">{error}</p>}
      <p>Add evidence to this device’s demo. Repeated reports by one rider count once.</p>
      <label>
        Hazard type
        <select value={kind} onChange={(e) => set(e.target.value as Kind)}>
          {kinds.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      <label>
        Metres from Baramunda (0–{lengthM})
        <input
          name="m"
          type="number"
          min="0"
          max={lengthM}
          defaultValue={Math.round(ride.m)}
          required
        />
      </label>
      <label>
        Simulated rider number (1–99)
        <input name="rider" type="number" min="1" max="99" defaultValue="7" required />
      </label>
      <button type="submit" className="btn dark wide">
        Save report
      </button>
    </form>
  )
}

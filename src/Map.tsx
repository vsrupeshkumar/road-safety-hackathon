import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type KeyboardEvent as ReactKeyEvent,
} from 'react'
import {
  Box,
  Navigation2,
  Flag,
  Plus,
  Minus,
  LocateFixed,
  Layers,
  TriangleAlert,
  Route,
  Scan,
  Footprints,
  Construction,
  CircleDashed,
  X,
  Maximize,
  Minimize,
  Hospital,
} from 'lucide-react'
import {
  type Point,
  position,
  road,
  lengthM,
  hospitals,
  osmLink,
  range,
  hazardDistance,
} from './route.ts'
import type { Hazard } from './engine.ts'

export type Geo = Record<string, Point[][]>
type Camera = {
  w: number
  h: number
  x: number
  y: number
  scale: number
  dark: boolean
  overview?: boolean
}
// Keep the full hospital layer in frame, including sites beyond the highway.
const north = Math.min(...hospitals.map(({ site }) => site[1]))
const south = Math.max(...hospitals.map(({ site }) => site[1]))
const labels: [string, number, number, number?][] = [
  ['Nayapalli', 6830, 8310],
  ['Jayadev Vihar', 7080, 4440],
  ['Acharya Vihar', 9970, 6460],
  ['Utkal University', 11700, 3950, 1],
  ['Saheed Nagar', 11950, 7440],
  ['Unit 8', 5450, 9610],
  ['Unit 4', 9600, 9240],
  ['Bapuji Nagar', 9210, 12470],
  ['IRC Village', 4890, 5900],
  ['Khandagiri', 1200, 11800],
  ['Rasulgarh', 14160, 6500],
  ['Forest Park', 7700, 13720],
  ['Gajapati Nagar', 7230, 2600],
  ['Unit 6', 8360, 10550],
  ['Kalinga Stadium', 8090, 7100, 1],
  ['Ekamra Kanan', 2700, 3900, 1],
  ['Tribal Museum', 4900, 8740, 1],
  ['Energy Park', 700, 13750, 1],
  ['Janta Maidan', 8020, 3330, 1],
  ['Nandankanan Rd', 7740, 3660, 74],
  ['Janpath Rd', 11260, 9440, -71],
  ['Biju Patnaik Rd', 8800, 9560, -88],
  ['CRP Square', 4910, 8540, 2],
  ['Science Park', 8850, 4460, 1],
  ['Regional College', 6750, 2250, 2],
  ['Iskcon Temple', 6230, 7420, 2],
  ['Fire Station Square', 3820, 9390, 2],
]
export function draw(el: HTMLCanvasElement, data: Geo, c: Camera) {
  const context = el.getContext('2d')
  if (!context) return
  const ctx = context
  const dpr = Math.min(2, Math.max(1.5, window.devicePixelRatio))
  el.width = Math.ceil(c.w * dpr)
  el.height = Math.ceil(c.h * dpr)
  const s = c.scale
  const night = c.dark
  ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (c.w / 2 - c.x * s), dpr * (c.h / 2 - c.y * s))
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const path = (points: Point[]) => {
    ctx.moveTo(...points[0])
    for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i])
  }
  for (const [kind, color] of [
    ['block', night ? '#20292f' : '#e7e8e8'],
    ['green', night ? '#18392f' : '#c3e7cd'],
    ['water', night ? '#194861' : '#a6d8fa'],
  ]) {
    ctx.fillStyle = color
    for (const l of data[kind] || []) {
      ctx.beginPath()
      path(l)
      ctx.fill()
    }
  }
  const f = c.overview ? 0.49 : Math.min(1.9, Math.max(0.8, Math.sqrt(s * 16)))
  function stroke(group: string, color: string, width: number) {
    ctx.beginPath()
    for (const p of data[group] || []) path(p)
    ctx.strokeStyle = color
    ctx.lineWidth = (width * f) / s
    ctx.stroke()
  }
  stroke('waterway', night ? '#275166' : '#a6d8fa', 2.2)
  stroke('rail', night ? '#444c50' : '#bbbdb6', 3)
  ctx.setLineDash([4 / s, 4 / s])
  stroke('rail', night ? '#22282c' : '#f7f7f7', 1.5)
  ctx.setLineDash([])
  stroke('lanes', night ? '#2a343b' : '#f8f9f6', night ? 1 : 1.65)
  stroke('minor', night ? '#323c42' : '#fff', night ? 1.65 : 2.65)
  const major: [string, number][] = [
    ['tertiary', 3.6],
    ['secondary', 4.4],
    ['primary', 6.5],
    ['trunk', 7.5],
  ]
  for (const [kind, w] of major) stroke(kind, night ? '#1e252b' : '#d8dadc', w + 1.5)
  for (const [kind, w] of major)
    stroke(kind, night ? (w > 5 ? '#47515b' : '#39444c') : '#fff', night ? w * 0.85 : w)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.lineWidth = 3.5 / s
  ctx.strokeStyle = night ? '#162024cc' : '#ffffffd9'
  // Labels overwhelm the road network at the smallest hospital overview scale.
  if (s < 0.018 || c.overview) return
  for (const [name, x, y, a] of labels) {
    if (
      (a === 2 && s < 0.096) ||
      (a && s < 0.048) ||
      (s < 0.043 && ['Unit 6', 'Unit 4', 'IRC Village', 'Acharya Vihar'].includes(name))
    )
      continue
    if (
      c.w < 570 &&
      (a || ['Saheed Nagar', 'Baramunda', 'Unit 6', 'Gajapati Nagar'].includes(name))
    )
      continue
    const px = (x - c.x) * s + c.w / 2,
      py = (y - c.y) * s + c.h / 2
    const edge = name.length * 3.8
    if (
      px < edge ||
      px > c.w - edge ||
      py < 10 ||
      py > c.h - 16 ||
      (py < 84 && (px < 245 || px > c.w - 175))
    )
      continue
    ctx.save()
    ctx.translate(x, y)
    if ((a && a > 2) || (a && a < 0)) ctx.rotate((a * Math.PI) / 180)
    const labelSize = c.w < 570 ? 11.5 : a ? 12.5 : 14.5
    ctx.font = `${a ? '540' : '620'} ${labelSize / s}px Inter, sans-serif`
    ctx.fillStyle = night
      ? a === 1
        ? '#83b59c'
        : a
          ? '#7b8c94'
          : '#adb8bc'
      : a === 1
        ? '#2e785c'
        : a
          ? '#75818f'
          : '#596574'
    ctx.strokeText(name, 0, 0)
    ctx.fillText(name, 0, 0)
    ctx.restore()
  }
  if (c.w > 480)
    for (const [x, y] of [
      [3310, 7700],
      [10130, 4860],
      [1710, 11460],
    ]) {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(1 / s, 1 / s)
      ctx.fillStyle = night ? '#44412f' : '#f9e598'
      ctx.strokeStyle = night ? '#706542' : '#d1b555'
      ctx.lineWidth = 0.8
      ctx.beginPath()
      ctx.roundRect(-19, -9, 38, 18, 4)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = night ? '#efd88b' : '#655636'
      ctx.font = 'bold 10px Inter, sans-serif'
      ctx.fillText('NH 16', 0, 0.5)
      ctx.restore()
    }
}

export function MapView({
  m,
  spots,
  select,
  dark,
  live = false,
  located = true,
  showRide,
  initialSupport = false,
}: {
  dark: boolean
  live?: boolean
  showRide?: () => void
  initialSupport?: boolean
  located?: boolean
  m: number
  spots: Hazard[]
  select: (h: Hazard) => void
}) {
  const [geo, setGeo] = useState<Geo>()
  const [error, setError] = useState(false)
  const [attempt, refresh] = useState(0)
  const [size, setSize] = useState({ w: 800, h: 440 })
  const [zoom, setZoom] = useState(1)
  const [center, setCenter] = useState<Point>([7000, 7540])
  const [layers, setLayers] = useState(false)
  const [tracking, follow] = useState(false)
  const [showHazards, toggleHazards] = useState(true)
  const [support, toggleSupport] = useState(initialSupport)
  const [expanded, expand] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const layersButton = useRef<HTMLButtonElement>(null)
  const expandButton = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const drag = useRef<{ from: Point; focus: Point } | null>(null)
  const p = position(m)
  const { w, h } = size
  const compact = w < 560
  // Fit the actual road between the layer controls and the floating player.
  const top = support
    ? compact || h < 460
      ? 90
      : 131
    : expanded
      ? 78
      : compact
        ? 64
        : h < 510
          ? 80
          : 131
  const bottom = expanded
    ? 56
    : compact
      ? showRide
        ? 102
        : 52
      : !showRide
        ? 90
        : h < 510
          ? 110
          : 148
  const scale =
    Math.min(
      w / (support ? 15500 : compact ? 12300 : 12400),
      Math.max(h - top - bottom, 84) / (support ? south - north : 5213),
    ) * zoom
  const focus = tracking && located ? p.point : center
  const x = Math.min(14200, Math.max(1400, focus[0]))
  const framing = (support ? (north + south) / 2 - 7540 : 400) + (bottom - top) / (2 * scale)
  const y = Math.min(13400, Math.max(1800, focus[1])) + (tracking && located ? 0 : framing)
  function place([px, py]: Point) {
    return { left: w / 2 + (px - x) * scale, top: h / 2 + (py - y) * scale }
  }
  // Offset close links in screen pixels only. Leaders retain the surveyed positions.
  const occupied = located ? [place(p.point)] : []
  const gap = compact ? 30 : 43
  const sites = support
    ? hospitals.map((hospital) => {
        const anchor = place(hospital.site)
        let pin = anchor
        for (let i = 0; i < 72; i++) {
          const { left, top } = pin
          if (occupied.every((other) => Math.hypot(left - other.left, top - other.top) >= gap))
            break
          const radius = (1 + Math.floor(i / 12)) * gap * 0.55
          const angle = (i * Math.PI) / 6
          pin = {
            left: anchor.left + radius * Math.cos(angle),
            top: anchor.top + radius * Math.sin(angle),
          }
          if (pin.left < 20 || pin.left > w - 60 || pin.top < top - 2 || pin.top > h - bottom)
            pin = anchor
        }
        occupied.push(pin)
        return { hospital, anchor, pin }
      })
    : []
  function tabIndex({ left, top }: ReturnType<typeof place>) {
    return left < 12 || top < 12 || left > w - 12 || top > h - 12 ? -1 : 0
  }
  // Keep the warning targets separate from the flags and rider. The short
  // leader points back to the original location even when two reports coincide.
  const end = place(road[road.length - 1])
  const start = place(road[0])
  const endsBelow = end.top < (compact ? 99 : 138)
  const pins =
    showHazards && !support
      ? spots.map((a) => {
          const anchor = place(position(a.m).point)
          let pin = anchor
          if (tabIndex(anchor) === 0) {
            const diameter = w < 560 && window.innerWidth <= 880 ? 27 : 40
            const clear = (pt: typeof pin) => {
              const { left, top } = pt
              if (
                left < diameter / 2 ||
                left > w - diameter / 2 ||
                top < (compact ? 58 : 73) ||
                top > h - 23
              )
                return false
              if (left > w - 58 && top > h - 184) return false
              if (
                Math.abs(top - end.top - (endsBelow ? 34 : -34)) < 28 &&
                left > end.left - 95 &&
                left < end.left + 58
              )
                return false
              if (Math.abs(top - start.top) < 28 && left > start.left && left < start.left + 139)
                return false
              return [end, start, ...occupied].every(
                (other) => Math.hypot(left - other.left, top - other.top) >= diameter,
              )
            }
            if (!clear(pin)) {
              for (let i = 0; i < 36; i++) {
                const radius = (Math.floor(i / 12) + 1) * diameter * 0.72
                const angle = ((i % 12) * Math.PI) / 6
                const option = {
                  left: anchor.left - radius * Math.sin(angle),
                  top: anchor.top - radius * Math.cos(angle),
                }
                if (clear(option)) {
                  pin = option
                  break
                }
              }
            }
            occupied.push(pin)
          }
          return { a, pin, anchor }
        })
      : []
  const next = spots.find((a) => a.confirmed && a.m > Math.round(m))
  function screen(pt: Point) {
    const point = place(pt)
    return `${point.left},${point.top}`
  }
  const travelled = [...road.slice(0, p.i), p.point].map(screen).join(' ')
  const remaining = [p.point, ...road.slice(p.i)].map(screen).join(' ')
  useEffect(() => {
    const ctrl = new AbortController()
    setError(false)
    fetch('./corridor.json', { signal: ctrl.signal, cache: attempt ? 'reload' : 'default' })
      .then((res) => res.json())
      .then(setGeo)
      .catch(() => {
        if (!ctrl.signal.aborted) setError(true)
      })
    return () => ctrl.abort()
  }, [attempt])
  useEffect(() => {
    const observer = new ResizeObserver(([e]) => {
      if (e.contentRect.width >= 240) setSize({ w: e.contentRect.width, h: e.contentRect.height })
    })
    const parent = canvas.current?.parentElement
    if (parent) observer.observe(parent)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!layers && !expanded) return
    function close(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      if (layers) {
        setLayers(false)
        layersButton.current?.focus()
      } else {
        expand(false)
        expandButton.current?.focus()
      }
    }
    function outside(e: Event) {
      if (
        e.target instanceof Node &&
        !panel.current?.contains(e.target) &&
        !layersButton.current?.contains(e.target)
      )
        setLayers(false)
    }
    window.addEventListener('keydown', close)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      window.removeEventListener('keydown', close)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [layers, expanded])
  useLayoutEffect(() => {
    if (!expanded) return
    // Prevent keyboard focus from moving behind the full-screen map.
    const hidden: HTMLElement[] = []
    let el = canvas.current?.parentElement
    while (el?.parentElement && el !== document.body) {
      for (const sibling of el.parentElement.children) {
        if (sibling instanceof HTMLElement && sibling !== el && !sibling.inert) {
          sibling.inert = true
          hidden.push(sibling)
        }
      }
      el = el.parentElement
    }
    return () => {
      for (const sibling of hidden) sibling.inert = false
    }
  }, [expanded])
  useEffect(() => {
    if (!located) follow(false)
  }, [located])
  useLayoutEffect(() => {
    if (geo && w && h && canvas.current) draw(canvas.current, geo, { w, h, x, y, scale, dark })
  }, [geo, x, y, w, h, scale, dark])
  function move(e: PointerEvent) {
    if (!drag.current || !e.isPrimary) return
    follow(false)
    setCenter([
      drag.current.focus[0] + (drag.current.from[0] - e.clientX) / scale,
      drag.current.focus[1] - framing + (drag.current.from[1] - e.clientY) / scale,
    ])
  }
  function reset() {
    follow(false)
    setZoom(1)
    setCenter([7000, 7540])
  }
  function pan(e: ReactKeyEvent<HTMLCanvasElement>) {
    const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
    const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
    if (e.key === 'Home') reset()
    else if (dx || dy) {
      follow(false)
      setCenter([x + (dx * 64) / scale, y - framing + (dy * 64) / scale])
    } else return
    e.preventDefault()
  }
  function switchView(value: boolean) {
    toggleSupport(value)
    reset()
  }
  return (
    <div className={`map${expanded ? ' full' : ''}`}>
      <canvas
        aria-label="NH 16 route from Baramunda to Vani Vihar"
        ref={canvas}
        tabIndex={0}
        aria-description="Arrow keys pan the map. Home fits the route."
        onKeyDown={pan}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { from: [e.clientX, e.clientY], focus: [x, y] }
        }}
        onPointerMove={move}
        onLostPointerCapture={() => {
          drag.current = null
        }}
      />
      <svg
        className={live ? 'track liveTrack' : 'track'}
        aria-hidden="true"
        width={w}
        height={h}
        viewBox={`0 0 ${w} ${h}`}
      >
        <polyline className="routeHalo" points={road.map(screen).join(' ')} />
        <polyline className="routeBase" points={road.map(screen).join(' ')} />
        <polyline className="covered" points={travelled} />
        <polyline className="future" points={remaining} />
        {[440, 1920, 4010, 5420].map((at) => {
          const point = position(at)
          const loc = place(point.point)
          return (
            at > m + 160 && (
              <path
                key={at}
                d="m-2,-3 3.5,3 -3.5,3"
                transform={`translate(${loc.left} ${loc.top}) rotate(${point.angle})`}
              />
            )
          )
        })}
        {pins.map(
          ({ a, anchor, pin }) =>
            pin !== anchor && (
              <line
                key={a.key}
                x1={anchor.left}
                y1={anchor.top}
                x2={pin.left}
                y2={pin.top}
                stroke="#ff8827"
                strokeWidth="2.3"
              />
            ),
        )}
        {sites.map(
          ({ hospital, anchor, pin }) =>
            pin !== anchor && (
              <line
                key={hospital.name}
                x1={anchor.left}
                y1={anchor.top}
                x2={pin.left}
                y2={pin.top}
                stroke="#cc2840"
              />
            ),
        )}
      </svg>
      {!support && (
        <>
          <span
            className="marker origin"
            data-close={located && m * scale < 25}
            style={place(road[0])}
          >
            <span>Baramunda</span>
          </span>
          <span
            className={`marker end ${endsBelow ? 'belowFlag' : ''}`}
            data-close={located && (lengthM - m) * scale < 25}
            style={place(position(lengthM).point)}
          >
            <Flag size={14} fill="currentColor" />
            <span>Vani Vihar</span>
          </span>
        </>
      )}
      {sites.map(({ hospital: a, pin }) => (
        <a
          href={osmLink(a.site)}
          target="_blank"
          rel="noreferrer"
          className="marker resource"
          key={a.name}
          aria-label={a.name}
          title={a.name}
          style={pin}
          tabIndex={tabIndex(pin)}
        >
          <Plus size={18} />
          <span>{a.name}</span>
        </a>
      ))}
      {pins.map(({ a, pin }) => (
        <button
          type="button"
          className={`marker spot ${!a.confirmed ? 'unconfirmed' : !live && a.m <= Math.round(m) ? 'passed' : a === next ? 'near' : 'futureSpot'}`}
          data-kind={a.kind}
          aria-label={`${a.kind} at ${a.m} m`}
          key={a.key}
          style={pin}
          tabIndex={tabIndex(pin)}
          onClick={() => {
            expand(false)
            select(a)
          }}
        >
          {!a.confirmed ? (
            <CircleDashed />
          ) : a.kind === 'Blind crossing' ? (
            <Footprints />
          ) : a.kind === 'Loose gravel' ? (
            <Construction />
          ) : (
            <TriangleAlert />
          )}
          {a === next &&
            !live &&
            located &&
            !support &&
            (!compact || expanded) &&
            pin.top > 132 && (
              <span className="pinLabel">
                {a.kind}
                <b>{hazardDistance(a.m - m)}</b>
              </span>
            )}
        </button>
      ))}
      {located && (
        <div className="marker rider" style={place(p.point)}>
          <Navigation2
            size={22}
            fill="currentColor"
            style={{ transform: `rotate(${p.angle + 90}deg)` }}
          />
        </div>
      )}
      {zoom !== 1 || center[0] !== 7000 || center[1] !== 7540 ? (
        <button type="button" className="fitBtn mapBox" onClick={reset}>
          <Scan />
          Fit route
        </button>
      ) : (
        <div className="mapSwitch mapBox">
          {showRide && (
            <button type="button" aria-pressed="false" onClick={showRide}>
              <Box />
              3D ride
            </button>
          )}
          <button type="button" aria-pressed={!support} onClick={() => switchView(false)}>
            <Route />
            Route
          </button>
          <button type="button" aria-pressed={support} onClick={() => switchView(true)}>
            <Hospital />
            Hospitals
          </button>
        </div>
      )}
      {support && <div className="mapCaption">OSM · Availability unknown</div>}
      <div className="mapTools">
        <button
          type="button"
          className="mapBox"
          ref={layersButton}
          aria-label="Map layers"
          aria-expanded={layers}
          onClick={() => setLayers(!layers)}
        >
          {layers ? <X /> : <Layers />}
        </button>
        {layers && (
          <div ref={panel} className="layerBox mapBox">
            <label>
              <input
                type="checkbox"
                checked={showHazards && !support}
                onChange={(e) => {
                  toggleHazards(e.target.checked)
                  if (support) switchView(false)
                }}
              />{' '}
              Road hazards
            </label>
            <label>
              <input type="checkbox" checked={support} onChange={() => switchView(!support)} />{' '}
              Mapped hospitals
            </label>
          </div>
        )}
        <button
          type="button"
          className="mapBox"
          ref={expandButton}
          aria-label={expanded ? 'Close full map' : 'Expand map'}
          onClick={() => expand(!expanded)}
        >
          {expanded ? <Minimize /> : <Maximize />}
        </button>
      </div>
      <div className="zoom">
        <button
          type="button"
          disabled={!located}
          aria-label="Locate rider"
          aria-pressed={tracking}
          className="mapBox"
          onClick={() => {
            if (tracking) {
              reset()
              return
            }
            follow(true)
            setZoom(2.4)
          }}
        >
          <LocateFixed />
        </button>
        <div className="mapBox">
          <button
            type="button"
            aria-label="Zoom in"
            disabled={zoom >= 4}
            onClick={() => setZoom(Math.min(zoom * 1.45, 4))}
          >
            <Plus />
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            disabled={zoom <= 1}
            onClick={() => {
              if (tracking) {
                follow(false)
                setCenter(p.point)
              }
              if (zoom <= 1.46) reset()
              else setZoom(zoom / 1.45)
            }}
          >
            <Minus />
          </button>
        </div>
      </div>
      {error && (
        <button type="button" className="retry" onClick={() => refresh(attempt + 1)}>
          Map unavailable · Retry
        </button>
      )}
      <div className="ruler" aria-hidden="true">
        {range(zoom > 2 ? 100 : zoom > 1 ? 200 : 500)}
        <i style={{ width: ((zoom > 2 ? 100 : zoom > 1 ? 200 : 500) * scale) / 0.56 }} />
      </div>
      <div className="credit">
        <a href="https://openfreemap.org" target="_blank" rel="noreferrer">
          OpenFreeMap
        </a>{' '}
        ·{' '}
        <a href="https://openmaptiles.org" target="_blank" rel="noreferrer">
          © OpenMapTiles
        </a>{' '}
        ·{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          © OpenStreetMap
        </a>
      </div>
    </div>
  )
}

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type CSSProperties,
} from 'react'
import {
  Navigation2,
  Flag,
  Plus,
  Minus,
  LocateFixed,
  Layers,
  TriangleAlert,
  Route,
  X,
  Maximize,
  Minimize,
  Ambulance,
} from 'lucide-react'
import { type Point, position, road, lengthM, centres, units } from './route.ts'
import type { Hazard } from './engine.ts'

type Geo = Record<string, Point[][]>
type Camera = { w: number; h: number; x: number; y: number; scale: number }
const labels: [string, number, number, number?][] = [
  ['Baramunda', 1680, 9080],
  ['Nayapalli', 6780, 8310],
  ['Jayadev Vihar', 7280, 4780],
  ['Acharya Vihar', 9630, 6270],
  ['Vani Vihar', 11980, 4740],
  ['Saheed Nagar', 11950, 7440],
  ['Unit 8', 5450, 9610],
  ['Unit 4', 9490, 9080],
  ['Bapuji Nagar', 9210, 12470],
  ['IRC Village', 5400, 5930],
  ['Khandagiri', 1200, 11800],
  ['Rasulgarh', 14160, 6500],
  ['Forest Park', 7700, 13720],
  ['Gajapati Nagar', 7230, 2600],
  ['Unit 6', 8360, 10550],
  ['Kalinga Stadium', 7960, 7370, 1],
  ['Ekamra Kanan', 2570, 4000, 1],
  ['Nandankanan Rd', 7740, 3660, 74],
  ['Janpath Rd', 11260, 9440, -71],
  ['Biju Patnaik Rd', 8800, 9560, -88],
  ['CRP Square', 4910, 8540, 2],
  ['Science Park', 8700, 4650, 1],
  ['Regional College', 10300, 3500, 2],
  ['Iskcon Temple', 6230, 7420, 2],
  ['Fire Station Square', 3820, 9390, 2],
]
function draw(el: HTMLCanvasElement, data: Geo, c: Camera) {
  const context = el.getContext('2d')
  if (!context) return
  const ctx = context
  const dpr = 2
  el.width = Math.ceil(c.w * dpr)
  el.height = Math.ceil(c.h * dpr)
  const s = c.scale
  ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (c.w / 2 - c.x * s), dpr * (c.h / 2 - c.y * s))
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const path = (points: Point[]) => {
    ctx.moveTo(...points[0])
    for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i])
  }
  for (const [kind, color] of [
    ['block', '#e1e2dc'],
    ['green', '#c7dfbe'],
    ['water', '#9ccfeb'],
  ]) {
    ctx.fillStyle = color
    for (const l of data[kind] || []) {
      ctx.beginPath()
      path(l)
      ctx.fill()
    }
  }
  const f = Math.min(1.9, Math.max(0.8, Math.sqrt(s * 16)))
  function stroke(group: string, color: string, width: number) {
    ctx.beginPath()
    for (const p of data[group] || []) path(p)
    ctx.strokeStyle = color
    ctx.lineWidth = (width * f) / s
    ctx.stroke()
  }
  stroke('waterway', '#b9d7eb', 2.2)
  stroke('rail', '#bbbdb6', 3)
  ctx.setLineDash([4 / s, 4 / s])
  stroke('rail', '#f7f7f7', 1.5)
  ctx.setLineDash([])
  stroke('lanes', '#f8f9f6', 1.35)
  stroke('minor', '#fff', 2.25)
  const major: [string, number][] = [
    ['tertiary', 3.6],
    ['secondary', 4.4],
    ['primary', 6.5],
    ['trunk', 7.5],
  ]
  for (const [kind, w] of major) stroke(kind, '#d2d4cd', w + 1.7)
  for (const [kind, w] of major) stroke(kind, '#fff', w)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.lineWidth = 3 / s
  ctx.strokeStyle = '#ffffffb5'
  for (const [name, x, y, a] of labels) {
    if (
      (a === 2 && s < 0.096) ||
      (a && s < 0.048) ||
      (s < 0.043 && ['Unit 6', 'Unit 4', 'IRC Village', 'Acharya Vihar'].includes(name))
    )
      continue
    ctx.save()
    ctx.translate(x, y)
    if ((a && a > 2) || (a && a < 0)) ctx.rotate((a * Math.PI) / 180)
    ctx.font = `${(a ? '500 ' : '600 ') + (a ? 11 : 12.5) / s}px Inter, sans-serif`
    ctx.fillStyle = a === 1 ? '#44714b' : a ? '#848981' : '#5c645e'
    ctx.strokeText(name, 0, 0)
    ctx.fillText(name, 0, 0)
    ctx.restore()
  }
  for (const [x, y] of [
    [3310, 7700],
    [10130, 4860],
    [1710, 11460],
  ]) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(1 / s, 1 / s)
    ctx.fillStyle = '#f9e598'
    ctx.strokeStyle = '#d1b555'
    ctx.lineWidth = 0.8
    ctx.beginPath()
    ctx.roundRect(-16, -8, 32, 16, 3)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#655636'
    ctx.font = 'bold 9px Inter, sans-serif'
    ctx.fillText('NH 16', 0, 0.5)
    ctx.restore()
  }
  ctx.beginPath()
  path(road)
  for (const [w, color] of [
    [12, '#ffffffcd'],
    [10, '#20271c'],
    [5.7, '#c2fa37'],
  ] as const) {
    ctx.strokeStyle = color
    ctx.lineWidth = w / s
    ctx.stroke()
  }
  for (const m of [500, 1830, 3950, 5520]) {
    const p = position(m)
    ctx.save()
    ctx.translate(...p.point)
    ctx.rotate((p.angle * Math.PI) / 180)
    ctx.scale(1 / s, 1 / s)
    ctx.beginPath()
    ctx.moveTo(-2, -3)
    ctx.lineTo(1.3, 0)
    ctx.lineTo(-2, 3)
    ctx.strokeStyle = '#253227'
    ctx.lineWidth = 1.8
    ctx.stroke()
    ctx.restore()
  }
}

export function MapView({
  m,
  spots,
  select,
}: {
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
  const [showHazards, toggleHazards] = useState(true)
  const [support, toggleSupport] = useState(false)
  const [expanded, expand] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const drag = useRef<Point | null>(null)
  const p = position(m)
  const { w, h } = size
  const scale = Math.min(w / 13000, h / 7400) * zoom
  const x = Math.max(w / scale / 2 - 100, Math.min(15400 - w / scale / 2, center[0]))
  const y = Math.max(
    Math.min(7540, h / scale / 2 + 400),
    Math.min(14600 - h / scale / 2, center[1]),
  )
  function place([px, py]: Point): CSSProperties {
    return { left: w / 2 + (px - x) * scale, top: h / 2 + (py - y) * scale }
  }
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
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') expand(false)
    }
    window.addEventListener('keydown', close)
    return () => {
      observer.disconnect()
      window.removeEventListener('keydown', close)
    }
  }, [])
  useLayoutEffect(() => {
    if (geo && w && h && canvas.current) draw(canvas.current, geo, { w, h, x, y, scale })
  }, [geo, x, y, w, h, scale])
  function move(e: PointerEvent) {
    if (!drag.current) return
    setCenter([
      x + (drag.current[0] - e.clientX) / scale,
      y + (drag.current[1] - e.clientY) / scale,
    ])
    drag.current = [e.clientX, e.clientY]
  }
  function reset() {
    setZoom(1)
    setCenter([7000, 7540])
  }
  return (
    <div className={`map${expanded ? ' full' : ''}`}>
      <canvas
        aria-label="NH 16 route from Baramunda to Vani Vihar"
        ref={canvas}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = [e.clientX, e.clientY]
        }}
        onPointerMove={move}
        onLostPointerCapture={() => {
          drag.current = null
        }}
      />
      <span className="marker origin" style={place(road[0])} />
      <span className="marker end" style={place(position(lengthM).point)}>
        <Flag size={14} fill="currentColor" />
      </span>
      {support &&
        [...centres, ...units]
          .filter((a) => a.available)
          .map((a) => (
            <span className="marker resource" key={a.name} title={a.name} style={place(a.site)}>
              {a.name.includes('Unit') ? <Ambulance size={18} /> : <Plus size={18} />}
            </span>
          ))}
      {showHazards &&
        spots.map((a) => (
          <button
            type="button"
            className={`marker spot ${a.confirmed ? '' : 'unconfirmed'}`}
            aria-label={`${a.kind} at ${a.m} m`}
            key={a.key}
            style={place(position(a.m).point)}
            onClick={() => {
              expand(false)
              select(a)
            }}
          >
            <TriangleAlert size={18} strokeWidth={2.5} />
          </button>
        ))}
      <div className="marker rider" style={place(p.point)}>
        <Navigation2
          size={22}
          fill="currentColor"
          style={{ transform: `rotate(${p.angle + 90}deg)` }}
        />
      </div>
      <button type="button" className="routeTag mapBox" title="Fit full route" onClick={reset}>
        <Route size={17} /> Baramunda <span>→</span> Vani Vihar
      </button>
      <div className="mapTools">
        <button
          type="button"
          className="mapBox"
          aria-label="Map layers"
          aria-expanded={layers}
          onClick={() => setLayers(!layers)}
        >
          {layers ? <X /> : <Layers />}
        </button>
        <button
          type="button"
          className="mapBox"
          aria-label={expanded ? 'Close full map' : 'Expand map'}
          onClick={() => expand(!expanded)}
        >
          {expanded ? <Minimize /> : <Maximize />}
        </button>
      </div>
      {layers && (
        <div className="layerBox mapBox">
          <label>
            <input
              type="checkbox"
              checked={showHazards}
              onChange={() => toggleHazards(!showHazards)}
            />{' '}
            Road hazards
          </label>
          <label>
            <input type="checkbox" checked={support} onChange={() => toggleSupport(!support)} />{' '}
            Demo responders
          </label>
        </div>
      )}
      <div className="zoom">
        <button
          type="button"
          aria-label="Locate rider"
          className="mapBox"
          onClick={() => {
            setCenter(p.point)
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

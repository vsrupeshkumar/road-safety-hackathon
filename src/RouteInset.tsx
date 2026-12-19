import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { draw, type Geo } from './Map.tsx'
import { position, road, sector, type Point } from './route.ts'
import type { Hazard } from './engine.ts'

const camera = { x: 7065, y: 7910, scale: 0.0202, w: 252, h: 150, dark: true, overview: true }
function project([x, y]: Point) {
  return [
    camera.w / 2 + (x - camera.x) * camera.scale,
    camera.h / 2 + (y - camera.y) * camera.scale,
  ].join(',')
}

// Paint the city once. Only the vector overlay moves as the replay advances.
function Inset({ m, spots, open }: { m: number; spots: Hazard[]; open: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const rider = position(m)
  useEffect(() => {
    const ctrl = new AbortController()
    fetch('./corridor.json', { signal: ctrl.signal })
      .then((r) => r.json())
      .then((data: Geo) => {
        if (canvas.current) draw(canvas.current, data, camera)
      })
      .catch(() => {
        /* The bundled route geometry still works without city blocks. */
      })
    return () => ctrl.abort()
  }, [])
  const point = project(rider.point)
  return (
    <button
      type="button"
      className="routeInset"
      onClick={open}
      aria-label={`Open route map near ${sector(m)}`}
    >
      <canvas ref={canvas} />
      <svg viewBox="0 0 252 150" aria-hidden="true">
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <polyline points={road.map(project).join(' ')} stroke="#0f141b" strokeWidth="8" />
          <polyline points={road.map(project).join(' ')} stroke="#8f9ba7" strokeWidth="3.5" />
          <polyline
            points={[rider.point, ...road.slice(rider.i)].map(project).join(' ')}
            stroke="#ff7437"
            strokeWidth="4"
          />
        </g>
        {spots
          .filter((s) => s.confirmed && s.m > Math.round(m))
          .map((s) => (
            <g key={s.key} transform={`translate(${project(position(s.m).point)})`}>
              <path
                d="M-7,4 0,-8 7,4 Z"
                stroke="#ffcc59"
                fill="#ffcc59"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <path stroke="#38220a" strokeWidth="1.9" d="M0 -4v4 M0 1v2" />
            </g>
          ))}
        <g transform={`translate(${project(road[road.length - 1])})`}>
          <circle r="8" fill="#fff" />
          <path d="M-2 4v-8l6 2-6 2" stroke="#1d2430" strokeWidth="1.4" />
        </g>
        <g transform={`translate(${point}) rotate(${rider.angle + 90})`}>
          <circle r="17" fill="#5798ff4a" />
          <circle r="10.4" fill="#3e77ff" stroke="white" strokeWidth="1.8" />
          <path d="M0 -7 L5 5 0 3 -5 5Z" fill="white" />
        </g>
      </svg>
      <span>
        {sector(m)} <ArrowUpRight />
      </span>
      <small>© OpenStreetMap</small>
    </button>
  )
}
export function RouteInset(props: Parameters<typeof Inset>[0]) {
  const [show, change] = useState(false)
  useEffect(() => {
    const query = matchMedia('(min-width:1100px) and (min-height:650px)')
    const update = () => change(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return show ? <Inset {...props} /> : null
}

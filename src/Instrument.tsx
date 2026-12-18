import { Maximize2, Motorbike } from 'lucide-react'
import { sector, startM } from './route.ts'
import type { Ride } from './engine.ts'

function Dial({ speed }: { speed: number }) {
  const position = Math.min(1, speed / 100)
  const arc = 'M 22.45 130 A 78 78 0 1 1 157.55 130'
  return (
    <div className="dial">
      <svg viewBox="0 0 180 150" aria-hidden="true">
        <defs>
          <linearGradient id="dialInk" x1="0%" y1="75%" x2="85%" y2="0%">
            <stop stopColor="#48cffa" />
            <stop offset="0.72" stopColor="#598aff" />
            <stop offset="1" stopColor="#7180fc" />
          </linearGradient>
        </defs>
        <g fill="none" strokeLinecap="round" strokeWidth="8.5">
          <path d={arc} stroke="#36445d" />
          <path
            d={arc}
            pathLength="100"
            stroke="url(#dialInk)"
            strokeDasharray={`${position * 100} 100`}
          />
        </g>
        {Array.from({ length: 41 }, (_, i) => (
          <line
            key={i * 6}
            transform={`rotate(${i * 6 - 120} 90 91)`}
            x1="90"
            y1="24"
            x2="90"
            y2={i % 4 === 0 ? 32 : 28}
            stroke={i / 40 <= position ? '#b5e7ff' : '#71819d'}
            strokeWidth={i % 4 === 0 ? 1.8 : 1}
          />
        ))}
        <circle
          r="5.5"
          cx="90"
          cy="13"
          transform={`rotate(${position * 240 - 120} 90 91)`}
          stroke="#5794ff"
          strokeWidth="3"
          fill="white"
        />
      </svg>
      <div>
        <b>{speed}</b> km/h
      </div>
    </div>
  )
}
const signal = (distance: number, lean: boolean) =>
  lean ? 6 + 2 * Math.sin(distance / 70) : 1.1 + 0.08 * Math.sin(distance / 38)
function Signal({ m, lean, stopped }: { m: number; lean: boolean; stopped: boolean }) {
  const value = stopped ? (lean ? 0 : 1) : signal(m - startM, lean)
  const path = Array.from({ length: 46 }, (_, i) => {
    const at = m - 10 * (45 - i)
    const y = lean
      ? (8 - signal(at - startM, true)) * 5 + 3
      : (1.18 - signal(at - startM, false)) * 120 + 4
    return `${(i ? 'L' : 'M') + i * 1.65},${stopped ? 14 : y.toFixed(1)}`
  }).join(' ')
  return (
    <div className="reading">
      <div>
        <span>{lean ? 'Lean angle' : 'Impact'}</span>
        <b>{lean ? `${Math.round(value)}°` : value.toFixed(1)}</b>
        {!lean && ' g'}
      </div>
      <svg viewBox="0 0 80 28" aria-hidden="true" style={{ color: lean ? '#58acff' : '#58d4bc' }}>
        <path
          d={path}
          stroke="currentColor"
          fill="none"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
    </div>
  )
}
export function Instrument({ ride, expand }: { ride: Ride; expand: () => void }) {
  return (
    <section className="instrument">
      <div className="between">
        <div className="row">
          <Motorbike /> Rider 07 <span>·</span>
          <span>{sector(ride.m)}</span>
        </div>
        <button type="button" onClick={expand} aria-label="Rider view" title="Rider view">
          <Maximize2 />
          <span>Rider view</span>
        </button>
      </div>
      <div className="stats">
        <Dial speed={ride.speed} />
        <div className="signals">
          <Signal m={ride.m} lean stopped={!ride.speed} />
          <Signal m={ride.m} lean={false} stopped={!ride.speed} />
        </div>
      </div>
    </section>
  )
}

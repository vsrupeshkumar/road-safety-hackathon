import { Maximize2, Motorbike } from 'lucide-react'
import { sector, startM } from './route.ts'
import type { Ride } from './engine.ts'

function Dial({ speed }: { speed: number }) {
  const position = Math.min(1, speed / 100)
  return (
    <div className="dial">
      <svg viewBox="0 0 180 151" aria-hidden="true">
        {Array.from({ length: 61 }, (_, i) => {
          const strong = i % 6 === 0
          return (
            <line
              key={i * 4}
              transform={`rotate(${i * 4 - 120} 90 91)`}
              x1="90"
              y1="7"
              x2="90"
              y2={strong ? 27 : 21}
              stroke={i / 60 <= position ? 'var(--signal)' : 'var(--tick)'}
              strokeWidth={strong ? 3.7 : 2.4}
            />
          )
        })}
        <path
          d="M85 31 L90 21 L95 31 Z"
          fill="var(--signal)"
          transform={`rotate(${position * 240 - 120} 90 91)`}
        />
        <text x="21" y="148">
          0
        </text>
        <text x="141" y="148">
          100
        </text>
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
      <svg
        viewBox="0 0 80 28"
        aria-hidden="true"
        style={{ color: lean ? 'var(--signal)' : 'var(--green)' }}
      >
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

import { useState } from 'react'
import { ArrowLeftRight } from 'lucide-react'
import { approach, record, heading, type Reading } from './approach.ts'
import { Modal } from './Panels.tsx'

const reports = [
  { m: 2825, kind: 'Pothole', confirmed: true },
  { m: 3075, kind: 'Blind crossing', confirmed: true },
]
const modes = ['Outbound', 'Return', 'Weak GPS', 'U-turn', 'GPS lost', 'GPS back'] as const

export function WarningLab() {
  const [mode, choose] = useState<(typeof modes)[number]>()
  const back = mode === 'Return'
  const accuracy = mode === 'Weak GPS' ? 45 : 8
  const lost = mode === 'GPS lost'
  const restored = mode === 'GPS back'
  const turning = mode === 'U-turn'
  const path = turning
    ? [2852, 2864, 2876, 2888, 2900, 2912, 2924, 2912, 2900]
    : restored
      ? [2804, 2816, 2900]
      : [2828, 2840, 2850, 2862, 2878, 2884, 2904, 2900]
  const readings = path.map((value, i) => ({
    t: restored && i === 2 ? 8000 : i * 1000,
    m: back ? 5800 - value : value,
    accuracy,
  }))
  const track = readings.reduce<Reading[]>(record, [])
  const m = track[track.length - 1].m
  const dir = heading(track, track[track.length - 1].t + (lost ? 7000 : 0))
  const { ahead, nearby } = approach(reports, m, accuracy, dir)
  const next = lost ? undefined : (ahead ?? nearby)
  const x = (position: number) => 60 + (position - 2825) * 1.12
  return (
    <>
      <button type="button" className="tryWarning" onClick={() => choose('Outbound')}>
        <ArrowLeftRight />
        Compare warnings
      </button>
      {mode && (
        <Modal title="Which warning comes first?" close={() => choose(undefined)}>
          <div className="warningLab">
            <p>
              Simulated ride in Nayapalli · Two confirmed reports, 250 m apart. Switch direction at
              the same spot.
            </p>
            <div className="labModes">
              {modes.map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={mode === name}
                  onClick={() => choose(name)}
                >
                  {name}
                </button>
              ))}
            </div>
            <svg
              viewBox="0 0 400 170"
              role="img"
              aria-label="The rider is 75 metres from the pothole and 175 metres from the crossing"
            >
              <rect width="400" height="170" rx="16" fill="#202526" />
              <path d="M0 64H400 M0 112H400" stroke="#9b9f9e" strokeWidth="2" />
              <path d="M0 88H400" stroke="#919594" strokeDasharray="15 9" strokeWidth="2" />
              {ahead && <path d={`M${x(m)} 88 H${x(ahead.m)}`} stroke="#ff682b" strokeWidth="5" />}
              {reports.map((r) => (
                <g key={r.kind}>
                  <text x={x(r.m)} y="32">
                    {r.kind}
                  </text>
                  <path
                    d={`M${x(r.m)} 43V88`}
                    stroke={r === next ? '#ff743f' : '#9b9f9e'}
                    strokeWidth="2"
                  />
                  <circle
                    cx={x(r.m)}
                    cy="88"
                    r="8"
                    fill={r === next ? '#ff743f' : '#b5baba'}
                    stroke="#202526"
                    strokeWidth="3"
                  />
                  <text x={x(r.m)} y="143" fill="#c7cbcb">
                    {Math.abs(r.m - m)} m
                  </text>
                </g>
              ))}
              <g transform={`translate(${x(m)} 88)`}>
                <ellipse rx={accuracy * 1.12 + 15} ry="23" fill="#9ad2ff" opacity=".2" />
                <circle r="17" fill="#fff" />
                {dir ? (
                  <path
                    d="M-8 -9L11 0L-8 9L-4 0Z"
                    transform={dir < 0 ? 'rotate(180)' : ''}
                    fill="#202526"
                  />
                ) : (
                  <circle r="7" fill="#202526" />
                )}
                <text y="55">{lost ? 'Last fix' : 'You'}</text>
              </g>
            </svg>
            <div className="labResult">
              <span>{lost ? 'Last report' : 'Nearest report'}</span>
              <b>Pothole · 75 m</b>
            </div>
            <div className="labResult activeResult">
              <span>Live ride</span>
              <b>
                {lost
                  ? 'Warnings paused'
                  : ahead
                    ? `${ahead.kind} · ${Math.abs(ahead.m - m)} m ahead`
                    : 'Direction uncertain'}
              </b>
            </div>
            <p>
              {lost
                ? 'No fix for seven seconds. The marker shows your last position. Switch to GPS back to see what happens on the first fresh reading.'
                : restored
                  ? 'The new fix is 84 m beyond the last one. It agrees with your earlier movement, so the crossing comes back into view immediately.'
                  : turning
                    ? 'Two readings show you coming back toward Baramunda. The pothole is now ahead, even though most of the earlier readings point the other way.'
                    : !dir
                      ? 'The fixes are accurate to only ±45 m. You still see the nearest report, with no claim that it’s ahead.'
                      : back
                        ? 'You’re heading back toward Baramunda. The pothole is now in front of you. Both methods agree.'
                        : 'You’ve passed the pothole. The last GPS reading drifted back 4 m, but the eight readings together show you’re still heading toward Vani Vihar.'}
            </p>
          </div>
        </Modal>
      )}
    </>
  )
}

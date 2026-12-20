import { Activity } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { type Detected, JoltDetector, fresh } from './jolt.ts'
import type { Kind } from './engine.ts'
import { sector } from './route.ts'

type Status = 'off' | 'asking' | 'listening' | 'blocked' | 'unsupported' | 'silent'
const fileAs: Kind[] = ['Pothole', 'Loose gravel']
const maxKept = 20

type Motion = typeof DeviceMotionEvent & { requestPermission?: () => Promise<'granted' | 'denied'> }

// Detected bumps wait here. The rider reviews them while parked and decides what,
// if anything, goes to the group. Nothing leaves the phone before that.
export function Jolts({
  active,
  kph,
  m,
  now,
  canFile,
  why,
  file,
}: {
  active: boolean
  kph: number | null
  m: number | undefined
  now: number
  canFile: boolean
  why: string
  file: (kind: Kind, m: number) => void
}) {
  const [status, setStatus] = useState<Status>('off')
  const [items, setItems] = useState<Detected[]>([])
  const [noise, setNoise] = useState(0)
  const live = useRef({ kph, m })
  live.current = { kph, m }
  const detector = useRef<JoltDetector>(undefined)
  const heard = useRef(false)

  useEffect(() => {
    if (status !== 'listening') return
    const d = new JoltDetector()
    detector.current = d
    heard.current = false
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity
      if (!a || a.x == null || a.y == null || a.z == null) return
      heard.current = true
      const { kph: speed, m: at } = live.current
      const jolt = d.update(performance.now(), [a.x, a.y, a.z], speed)
      if (jolt && at != null && speed != null) {
        setItems((prev) =>
          [
            {
              id: `${Date.now()}-${prev.length}`,
              at: Date.now(),
              m: Math.round(at),
              kph: Math.round(speed),
              peak: Math.round(jolt.peak * 10) / 10,
            },
            ...prev,
          ].slice(0, maxKept),
        )
      }
    }
    window.addEventListener('devicemotion', onMotion)
    const meter = setInterval(() => setNoise(d.noise()), 500)
    // Some desktops and locked-down browsers grant the API but never send readings.
    const silent = setTimeout(() => {
      if (!heard.current) setStatus('silent')
    }, 4000)
    return () => {
      window.removeEventListener('devicemotion', onMotion)
      clearInterval(meter)
      clearTimeout(silent)
    }
  }, [status])

  useEffect(() => {
    if (!active) {
      setStatus('off')
      setItems([])
    }
  }, [active])

  async function toggle() {
    if (status === 'listening' || status === 'asking') return setStatus('off')
    const Motion_ = (window as unknown as { DeviceMotionEvent?: Motion }).DeviceMotionEvent
    if (!Motion_) return setStatus('unsupported')
    if (typeof Motion_.requestPermission === 'function') {
      setStatus('asking')
      try {
        const answer = await Motion_.requestPermission()
        return setStatus(answer === 'granted' ? 'listening' : 'blocked')
      } catch {
        return setStatus('blocked')
      }
    }
    setStatus('listening')
  }

  if (!active) return null
  const visible = fresh(items, now)
  const on = status === 'listening' || status === 'asking'
  const line: Record<Status, string> = {
    off: 'Off. Turn on to let the phone notice jolts while you ride.',
    asking: 'Waiting for permission to read motion…',
    listening: `Listening. Road noise ${noise.toFixed(1)} m/s². Bumps count above 8 km/h.`,
    blocked: 'Motion access was refused. Allow motion sensors in site settings.',
    unsupported: 'This browser has no motion sensor access.',
    silent: 'No readings arrived. This device or browser is not sending motion data.',
  }
  return (
    <section className="liveBox joltBox" aria-label="Bump detection" data-status={status}>
      <div className="between">
        <h2 className="row">
          <Activity /> Bump detection
        </h2>
        <button type="button" className="btn" aria-pressed={on} onClick={toggle}>
          {on ? 'Stop' : 'Detect bumps'}
        </button>
      </div>
      <p role="status">{line[status]}</p>
      <small>
        Motion stays on this phone. A detected bump is only a suggestion. Review it while parked,
        then file it or dismiss it.
      </small>
      {visible.length > 0 && (
        <ul className="joltList">
          {visible.map((d) => (
            <li key={d.id}>
              <span>
                <b>{sector(d.m)}</b> · {d.m} m · {d.kph} km/h · {d.peak} m/s²
                <small>{Math.max(0, Math.round((now - d.at) / 1000))} s ago</small>
              </span>
              <span className="joltActions">
                {fileAs.map((kind) => (
                  <button
                    type="button"
                    className="btn"
                    key={kind}
                    disabled={!canFile}
                    onClick={() => {
                      file(kind, d.m)
                      setItems((prev) => prev.filter((x) => x.id !== d.id))
                    }}
                  >
                    File as {kind.toLowerCase()}
                  </button>
                ))}
                <button
                  type="button"
                  className="link"
                  onClick={() => setItems((prev) => prev.filter((x) => x.id !== d.id))}
                >
                  Dismiss
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {visible.length > 0 && !canFile && <p role="status">{why}</p>}
    </section>
  )
}

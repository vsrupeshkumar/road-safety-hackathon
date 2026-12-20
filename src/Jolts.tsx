import { Activity } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { type Detected, JoltDetector, fresh, keepMs } from './jolt.ts'
import type { Kind } from './engine.ts'
import { sector } from './route.ts'
import { locateEvent, type MotionFix } from './motion.ts'

type Status = 'off' | 'asking' | 'listening' | 'blocked' | 'unsupported' | 'silent'
const fileAs: Kind[] = ['Pothole', 'Loose gravel']
const maxKept = 20

type Motion = typeof DeviceMotionEvent & { requestPermission?: () => Promise<'granted' | 'denied'> }

// Detected bumps wait here. The rider reviews them while parked and decides what,
// if anything, goes to the group. Nothing leaves the phone before that.
export function Jolts({
  active,
  kph,
  fixes,
  now,
  canFile,
  stillNow,
  why,
  file,
}: {
  active: boolean
  kph: number | null
  /** Recent corridor fixes. The jolt's location comes from fixes near its own time. */
  fixes: MotionFix[]
  now: number
  canFile: boolean
  /** Re-evaluates the shared motion gate at the moment of filing. */
  stillNow: () => boolean
  why: string
  /** Files with the original observation time, never the review time. */
  file: (kind: Kind, m: number, observedAt: number) => void
}) {
  const [status, setStatus] = useState<Status>('off')
  const [items, setItems] = useState<Detected[]>([])
  const [noise, setNoise] = useState(0)
  const live = useRef({ kph })
  live.current = { kph }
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
      const { kph: speed } = live.current
      // performance.now() is monotonic and times the detector. Date.now() at the
      // event is the wall-clock observation time shared with GPS fix timestamps.
      const jolt = d.update(performance.now(), [a.x, a.y, a.z], speed)
      if (jolt && speed != null) {
        const observedAt = Date.now()
        setItems((prev) =>
          [
            {
              id: `${observedAt}-${prev.length}`,
              at: observedAt,
              m: null,
              kph: Math.round(speed),
              peak: Math.round(jolt.peak * 10) / 10,
              located: 'pending' as const,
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
  // Resolve each jolt's position once, from fixes around its own time. The later
  // parking position is never used. An unresolved jolt becomes uncertain.
  useEffect(() => {
    setItems((prev) => {
      let changed = false
      const next = prev.map((d) => {
        if (d.located !== 'pending') return d
        const where = locateEvent(d.at, fixes, Date.now())
        if (where.status === 'pending') return d
        changed = true
        return where.status === 'located'
          ? { ...d, m: where.m, located: where.method }
          : { ...d, located: 'uncertain' as const }
      })
      return changed ? next : prev
    })
  }, [fixes, now])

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
  const ago = (ms: number) =>
    ms < 60000 ? `${Math.round(ms / 1000)} s` : `${Math.floor(ms / 60000)} min`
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
            <li key={d.id} data-located={d.located}>
              <span>
                {d.m != null ? (
                  <>
                    <b>{sector(d.m)}</b> · {d.m} m
                    {d.located === 'interpolated' ? ' (between two fixes)' : ''}
                  </>
                ) : d.located === 'pending' ? (
                  <b>Locating…</b>
                ) : (
                  <b>Location uncertain</b>
                )}{' '}
                · {d.kph} km/h · {d.peak} m/s²
                <small>
                  Felt {ago(now - d.at)} ago · counts for {ago(Math.max(0, keepMs - (now - d.at)))}{' '}
                  more
                  {d.located === 'uncertain' &&
                    ' · No fix close to the jolt, so it cannot be filed at a guessed spot.'}
                </small>
              </span>
              <span className="joltActions">
                {fileAs.map((kind) => (
                  <button
                    type="button"
                    className="btn"
                    key={kind}
                    disabled={!canFile || d.m == null}
                    onClick={() => {
                      if (d.m == null || !stillNow()) return
                      file(kind, d.m, d.at)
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

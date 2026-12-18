import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Bike, Pause, Play, RotateCcw, TriangleAlert, X } from 'lucide-react'
import { Tile } from './Dock.tsx'
import { startM } from './route.ts'
import type { createScene, Frame } from './scene/render.ts'
import './film.css'

const duration = 16
const travel = (t: number, a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)))
function ease(t: number, a: number, b: number) {
  const x = travel(t, a, b)
  return x * x * (3 - 2 * x)
}
function pop(t: number, a: number, b: number) {
  const x = travel(t, a, b) - 1
  return 1 + 2.4 * x ** 3 + 1.4 * x * x
}
const itemNumbers = [0, 1, 2, 3, 4]
function FlyBy({ t }: { t: number }) {
  const turn = ease(t, 0.8, 3.3)
  const punch = ease(t, 3.14, 3.86)
  const focus = 1.38 - 2.4 * ease(t, -0.75, 2.25) + 1.02 * turn + punch
  const lens = 3.16 - 2.16 * turn
  return (
    <div className="flyBy">
      <div
        className="horizon"
        style={{ transform: `translateX(${-7 * turn}%) scale(${1.12 - 0.11 * turn})` }}
      />
      <div
        className="glassTray"
        style={{
          transform: `perspective(75cqw) scale(${lens}) rotateZ(${-7 + 7 * turn}deg) rotateY(${65 - 65 * turn}deg) rotateX(${12 - 12 * turn}deg) translateX(${focus * 15}cqw)`,
        }}
      >
        {itemNumbers.map((i) => {
          const depth = Math.abs(focus + i - 2)
          const scale =
            1 + 0.18 * Math.max(0, 1 - depth) * (1 - turn) + (i === 1 ? 15 * punch ** 3 : 0)
          return (
            <div
              key={i}
              style={{
                transform: `translateZ(1.4cqw) scale(${scale})`,
                filter: `blur(${Math.max(0, depth - 0.36) * 0.19 * (1 - turn)}cqw)`,
                zIndex: i === 1 ? 5 : 1,
              }}
            >
              <Tile item={i} />
            </div>
          )
        })}
      </div>
      <div className="flash" style={{ opacity: ease(t, 3.52, 3.81) }} />
    </div>
  )
}

const tags = [
  { id: 12, x: -22, y: -12, angle: -8 },
  { id: 13, x: 28, y: -15, angle: 9 },
  { id: 14, x: 4, y: 13, angle: -3 },
]
function TypeSequence({ t }: { t: number }) {
  const votes = t >= 5.4
  const burst = t >= 7.56
  const phrase = burst ? 'One warning.' : votes ? 'Three reports.' : 'One pothole.'
  const start = burst ? 7.56 : votes ? 5.4 : 3.8
  const cut = burst ? 9.55 : votes ? 7.56 : 5.4
  const out = ease(t, cut - 0.36, cut)
  const expand = ease(t, 7.52, 8.53)
  return (
    <div key={phrase} className={`typeshot ${burst ? 'warningShot' : votes ? 'voteShot' : ''}`}>
      {burst && (
        <div
          className="burst"
          style={{
            transform: `scale(${expand * 1.2 + out}) rotate(${t * 14}deg)`,
            opacity: 1 - out,
          }}
        />
      )}
      <div
        className="filmHeadline"
        style={{ transform: `scale(${1 + out * 0.14})`, opacity: 1 - out }}
      >
        {phrase.split(' ').map((word, i) => (
          <span
            key={word}
            style={{
              transform:
                'translateY(' +
                ((1 - pop(t, start + i * 0.09, start + 0.61 + i * 0.09)) * 135 - out * 120) +
                '%)',
            }}
          >
            {word}
          </span>
        ))}
      </div>
      {votes &&
        !burst &&
        tags.map(({ id, x, y, angle }, i) => {
          const enter = pop(t, start + 0.18 + i * 0.18, start + 0.72 + i * 0.18)
          return (
            <div
              className="filmRider"
              key={id}
              style={{
                transform:
                  'translate(' +
                  x * (1 - out) +
                  'cqw,' +
                  (y + 0.54 * Math.sin(t * 5 + i)) * (1 - out) +
                  'cqw) rotate(' +
                  angle +
                  'deg) scale(' +
                  enter * (1 - out) +
                  ')',
              }}
            >
              <Bike />
              Rider {id}
            </div>
          )
        })}
    </div>
  )
}

// Both seeking and playback sample the same distance. The film never dispatches ride events.
const trackingStart = 9.55
const trackEnd = 13.44
const travelled = (t: number) => (Math.max(0, t - trackingStart) * 48) / 3.6
function TrackingShot({ t }: { t: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<ReturnType<typeof createScene> | null>(null)
  const latest = useRef<Frame | null>(null)
  const [ready, setReady] = useState(false)
  const tracking = t >= trackingStart && t < trackEnd
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    let closed = false
    const lost = () => setReady(false)
    canvas.addEventListener('webglcontextlost', lost)
    import('./scene/render.ts')
      .then(({ createScene }) => {
        if (closed) return
        renderer.current = createScene(canvas)
        setReady(true)
      })
      .catch(lost)
    return () => {
      closed = true
      canvas.removeEventListener('webglcontextlost', lost)
      renderer.current?.dispose()
      renderer.current = null
    }
  }, [])
  useLayoutEffect(() => {
    if (!ready || !tracking || !ref.current) return
    const progress = ease(t, trackingStart - 0.44, trackEnd + 0.37)
    latest.current = {
      m: startM + travelled(t),
      dark: false,
      wet: false,
      angle: 49 - 48 * progress,
      speed: 48,
      playing: false,
      tracking: progress,
    }
    renderer.current?.draw(latest.current)
  }, [ready, tracking, t])
  useEffect(() => {
    if (!ready || !tracking || !ref.current) return
    const resize = new ResizeObserver(() => {
      if (latest.current) renderer.current?.draw(latest.current)
    })
    resize.observe(ref.current)
    return () => resize.disconnect()
  }, [ready, tracking])
  const enter = ease(t, trackingStart, trackingStart + 0.52)
  const leave = ease(t, trackEnd - 0.42, trackEnd)
  return (
    <div className="trackingShot" style={{ visibility: tracking ? 'visible' : 'hidden' }}>
      <canvas ref={ref} data-ready={ready} style={{ opacity: ready ? 1 : 0 }} />
      <div
        className="trackingText"
        style={{
          opacity: enter * (1 - leave),
          transform: `translateX(${-12 * (1 - enter)}cqw)`,
        }}
      >
        <span>
          <TriangleAlert />
          Pothole ahead
        </span>
        <b>
          {Math.round(520 - travelled(t))}
          <small> m</small>
        </b>
        <div>NH 16 · Bhubaneswar · Simulation</div>
      </div>
      <div className="flash" style={{ opacity: 1 - enter + leave }} />
    </div>
  )
}

function EndCard({ t }: { t: number }) {
  const arrive = pop(t, trackEnd, trackEnd + 0.66)
  const reveal = ease(t, trackEnd + 0.24, trackEnd + 0.96)
  const subtitle = ease(t, trackEnd + 0.65, trackEnd + 1.18)
  return (
    <div className="endCard">
      <div style={{ transform: `translateY(${2 * (1 - subtitle)}cqw)` }}>
        <img
          src="./mark.svg"
          alt=""
          style={{ transform: `rotate(${-28 * (1 - arrive)}deg) scale(${arrive})` }}
        />
        <div style={{ width: `${reveal * 45}cqw` }}>RoadRelay</div>
      </div>
      <p style={{ opacity: subtitle, transform: `translateY(${2 * (1 - subtitle)}cqw)` }}>
        Pass a report by QR, even offline.
      </p>
    </div>
  )
}

export function RideStory({ close }: { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [playing, play] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [t, seek] = useState(0)
  const elapsed = useRef(0)
  useEffect(() => {
    const el = dialog.current
    const trigger = document.activeElement
    el?.showModal()
    const hide = () => {
      if (document.hidden) play(false)
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      el?.close()
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus({ preventScroll: true })
    }
  }, [])
  useEffect(() => {
    if (!playing) return
    const start = performance.now() - elapsed.current * 1000
    let id = 0
    function tick(now: number) {
      elapsed.current = Math.min(duration, Math.max(0, (now - start) / 1000))
      seek(elapsed.current)
      if (elapsed.current < duration) id = requestAnimationFrame(tick)
      else play(false)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [playing])
  const ended = t >= duration
  function toggle() {
    if (ended) {
      elapsed.current = 0
      seek(0)
    }
    play(!playing)
  }
  return (
    <dialog
      ref={dialog}
      className="cinema"
      aria-label="RoadRelay film"
      aria-describedby="synopsis"
      onClose={close}
    >
      <p id="synopsis" hidden>
        Three riders report one pothole. The simulated ride shows a warning ahead. Riders without
        data can pass a report by QR while stopped.
      </p>
      <div className="filmStage" aria-hidden="true">
        {t < 3.8 ? (
          <FlyBy t={t} />
        ) : t < trackingStart ? (
          <TypeSequence t={t} />
        ) : t >= trackEnd ? (
          <EndCard t={t} />
        ) : null}
        <TrackingShot t={t} />
      </div>
      <button
        type="button"
        aria-label="Close film"
        className="filmClose"
        onClick={() => dialog.current?.close()}
      >
        <X />
      </button>
      <div className="filmControls">
        <button
          type="button"
          aria-label={ended ? 'Replay film' : playing ? 'Pause film' : 'Resume film'}
          onClick={toggle}
        >
          {ended ? (
            <RotateCcw />
          ) : playing ? (
            <Pause fill="currentColor" />
          ) : (
            <Play fill="currentColor" />
          )}
        </button>
        <input
          aria-label="Film time"
          type="range"
          min="0"
          max={duration}
          step=".01"
          value={t}
          onChange={(e) => {
            play(false)
            elapsed.current = Number(e.target.value)
            seek(elapsed.current)
          }}
        />
        <span>
          0:{String(Math.floor(t)).padStart(2, '0')} / 0:{duration}
        </span>
      </div>
    </dialog>
  )
}

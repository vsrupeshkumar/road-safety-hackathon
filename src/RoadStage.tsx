import { Box, Camera, CloudRain, Hospital, Route, Sun, Timer, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { brakingAt, type Hazard, type Ride } from './engine.ts'
import { MapView } from './Map.tsx'
import { RouteInset } from './RouteInset.tsx'
import { hazardDistance } from './route.ts'
import type { createScene, Frame } from './scene/render.ts'

function Street({
  ride,
  dark,
  next,
  angle,
  helmet,
  onFail,
}: {
  ride: Ride
  dark: boolean
  next?: Hazard
  angle: number
  helmet: boolean
  onFail: () => void
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const scene = useRef<ReturnType<typeof createScene> | null>(null)
  const latest = useRef<Frame>({
    m: ride.m,
    dark,
    wet: ride.wet,
    speed: ride.speed,
    playing: ride.playing,
    angle,
    helmet,
    next,
  })
  const [loaded, ready] = useState(false)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    let disposed = false
    const observer = new ResizeObserver(() => scene.current?.draw(latest.current))
    function fail() {
      if (!disposed) onFail()
    }
    canvas.addEventListener('webglcontextlost', fail)
    import('./scene/render.ts')
      .then(({ createScene }) => {
        if (disposed) return
        scene.current = createScene(canvas)
        observer.observe(canvas)
        scene.current.draw(latest.current)
        ready(true)
      })
      .catch(fail)
    return () => {
      disposed = true
      observer.disconnect()
      canvas.removeEventListener('webglcontextlost', fail)
      scene.current?.dispose()
      scene.current = null
    }
  }, [onFail])
  useEffect(() => {
    const current = scene.current
    const from = latest.current
    const to = {
      m: ride.m,
      dark,
      wet: ride.wet,
      speed: ride.speed,
      playing: ride.playing,
      angle,
      helmet,
      next,
    }
    if (
      !current ||
      from.helmet !== helmet ||
      matchMedia('(prefers-reduced-motion: reduce)').matches ||
      (!ride.playing && from.angle === angle) ||
      Math.abs(to.m - from.m) > 40
    ) {
      latest.current = to
      current?.draw(to)
      return
    }
    const start = performance.now()
    const duration = ride.playing ? 200 : 680
    let id = 0
    function animate(t: number) {
      const fraction = Math.min(1, Math.max(0, (t - start) / duration))
      const orbit = fraction * fraction * (3 - 2 * fraction)
      latest.current = {
        ...to,
        m: from.m + (to.m - from.m) * fraction,
        angle: from.angle + (angle - from.angle) * orbit,
      }
      current?.draw(latest.current)
      if (fraction < 1) id = requestAnimationFrame(animate)
    }
    id = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(id)
  }, [ride.m, ride.wet, ride.speed, ride.playing, angle, helmet, dark, next?.m, next?.kind])
  return (
    <>
      <canvas aria-label="Illustrative NH 16 motorcycle replay" className="street" ref={ref} />
      {!loaded && (
        <span className="loadingStreet" role="status">
          Preparing the 3D ride…
        </span>
      )}
    </>
  )
}

const angles = [9, 0, -18, 0]
export function RoadStage({
  ride,
  dark,
  spots,
  surface,
  practice,
  select,
}: {
  ride: Ride
  dark: boolean
  practice: () => void
  surface: () => void
  spots: Hazard[]
  select: (h: Hazard) => void
}) {
  const [mode, setMode] = useState<'ride' | 'route' | 'hospitals' | 'fallback'>(
    // The flat map is the default. The 3D scene is opt-in: the tab, or ?view=3d.
    new URLSearchParams(location.search).get('view') === '3d' ? 'ride' : 'route',
  )
  const [camera, change] = useState(0)
  const fail = useRef(() => setMode('fallback'))
  const next = spots.find((h) => h.confirmed && h.m > Math.round(ride.m))
  const gap = next ? next.m - ride.m : Infinity
  const { reserve } = brakingAt(ride.speed, ride.wet, gap)
  if (mode !== 'ride')
    return (
      <>
        <MapView
          m={ride.m}
          dark={dark}
          spots={spots}
          select={select}
          initialSupport={mode === 'hospitals'}
          showRide={() => setMode('ride')}
        />
        {mode === 'fallback' && (
          <div className="fallback" role="status">
            3D unavailable. Replay continues on the map.
          </div>
        )}
      </>
    )
  return (
    <div className="roadScene" data-wet={ride.wet}>
      <Street
        ride={ride}
        dark={dark}
        angle={angles[camera]}
        helmet={camera === 1}
        next={next}
        onFail={fail.current}
      />
      {next && gap <= 150 && ride.speed > 0 && (
        <button
          type="button"
          className="streetWarning"
          onClick={() => select(next)}
          data-late={reserve < 0}
        >
          <TriangleAlert />
          <span>
            <strong>
              {next.kind} · {hazardDistance(gap)}
            </strong>
            <small>
              {reserve < 0 ? `${-reserve} m stopping shortfall` : `Braking point in ${reserve} m`}
            </small>
          </span>
        </button>
      )}
      <div className="mapSwitch mapBox">
        <button type="button" aria-pressed="true" onClick={() => change(0)}>
          <Box />
          3D ride
        </button>
        <button type="button" aria-pressed="false" onClick={() => setMode('route')}>
          <Route />
          Route
        </button>
        <button type="button" aria-pressed="false" onClick={() => setMode('hospitals')}>
          <Hospital />
          Hospitals
        </button>
      </div>
      <RouteInset m={ride.m} spots={spots} open={() => setMode('route')} />
      <div className="mapTools">
        <button type="button" className="practiceOpen" onClick={practice}>
          <Timer />
          Brake practice
        </button>
        <button
          type="button"
          className="surfaceToggle"
          onClick={surface}
          aria-label={ride.wet ? 'Switch simulation to dry road' : 'Switch simulation to wet road'}
          title={ride.wet ? 'Switch simulation to dry road' : 'Switch simulation to wet road'}
        >
          {ride.wet ? <CloudRain /> : <Sun />}
          <span>{ride.wet ? 'Wet road' : 'Dry road'}</span>
        </button>
        <button
          type="button"
          className="mapBox"
          title="Change camera"
          aria-label="Change camera"
          onClick={() => change((camera + 1) % angles.length)}
        >
          <Camera />
        </button>
      </div>
    </div>
  )
}

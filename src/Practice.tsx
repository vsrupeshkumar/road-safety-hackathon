import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, CloudRain, Footprints, RotateCcw, Sun, Timer, X } from 'lucide-react'
import { attempt, brakingMotion, crossingDistance, practiceSpeeds } from './practice.ts'
import { startM } from './route.ts'
import { deceleration } from './engine.ts'
import type { createScene, Frame } from './scene/render.ts'
import './practice.css'

type Phase = 'setup' | 'wait' | 'cue' | 'braking' | 'early' | 'missed' | 'result'
const feedback = {
  early: 'You pressed before the cue.',
  missed: 'The bike reached the crossing before you braked.',
}
const elapsed = (start: number) => Math.max(0, (performance.now() - start) / 1000)
function Road({
  speed,
  wet,
  dark,
  gap,
  moving,
  prepared,
  reviewTime,
}: {
  speed: number
  wet: boolean
  dark: boolean
  gap: number
  moving: boolean
  prepared: () => void
  reviewTime?: number
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const render = useRef<ReturnType<typeof createScene> | null>(null)
  const current = useRef<Frame>({ m: startM, angle: 0, speed, dark, wet, playing: false })
  const [fallback, change] = useState(false)
  useEffect(() => {
    current.current = {
      m: startM + crossingDistance - gap,
      angle: 0,
      speed,
      dark,
      wet,
      playing: moving,
      helmet: reviewTime === undefined,
      review: reviewTime === undefined ? undefined : { time: reviewTime, speed },
      practiceGap: gap,
    }
    render.current?.draw(current.current)
  }, [speed, wet, dark, gap, moving, reviewTime])
  useEffect(() => {
    const el = canvas.current
    if (!el || fallback) return
    let gone = false
    function lost() {
      if (!gone) {
        change(true)
        prepared()
      }
    }
    const resize = new ResizeObserver(() => render.current?.draw(current.current))
    el.addEventListener('webglcontextlost', lost)
    import('./scene/render.ts')
      .then(({ createScene }) => {
        if (gone) return
        render.current = createScene(el)
        resize.observe(el)
        render.current.draw(current.current)
        prepared()
      })
      .catch(lost)
    return () => {
      gone = true
      el.removeEventListener('webglcontextlost', lost)
      resize.disconnect()
      render.current?.dispose()
      render.current = null
    }
  }, [prepared, fallback])
  return fallback ? (
    <div className="practiceStatic" role="status">
      Text mode · 3D unavailable
    </div>
  ) : (
    <canvas
      aria-label={
        reviewTime === undefined
          ? 'Simulated approach to a pedestrian crossing'
          : 'Overhead comparison of stopping positions'
      }
      ref={canvas}
    />
  )
}

function Review({ speed, wet, time }: { speed: number; wet: boolean; time: number }) {
  const run = attempt(speed, wet, time)
  const alt = speed === 30 ? 48 : 30
  const compare = attempt(alt, wet, time)
  const max = Math.max(run.total, compare.total, crossingDistance) * 1.1
  const pct = (n: number) => `${(100 * n) / max}%`
  const ahead = run.reserve > 0
  // Subtract the totals shown on screen. Keep both 3D paths at full precision.
  const difference = Math.abs(Number(compare.total.toFixed(1)) - Number(run.total.toFixed(1)))
  return (
    <>
      <h2>
        {Math.abs(run.reserve) < 0.05 ? (
          'Right at the line'
        ) : (
          <>
            <span>{Math.abs(run.reserve).toFixed(1)} m</span> {ahead ? 'before' : 'past'}
            <br /> the crossing
          </>
        )}
      </h2>
      <p>
        Reaction time <strong>{time.toFixed(2)} s</strong> · {wet ? 'Wet' : 'Dry'} road
      </p>
      <div className="runPlot">
        <span style={{ left: pct(crossingDistance) }}>42 m</span>
        {[
          { pace: speed, result: run },
          { pace: alt, result: compare },
        ].map(({ pace, result }) => {
          return (
            <div key={pace}>
              <b>{pace} km/h</b>
              <strong>{result.total.toFixed(1)} m</strong>
              <div className="runTrack">
                <i style={{ width: pct(result.reaction) }} />
                <i style={{ width: pct(result.braking) }} />
                <i style={{ left: pct(crossingDistance) }} />
              </div>
            </div>
          )
        })}
      </div>
      <div className="runKey">
        <span>Reaction</span>
        <span>Braking</span>
      </div>
      <p>
        With the same reaction time, starting at {Math.min(speed, alt)} instead of{' '}
        {Math.max(speed, alt)} km/h cuts <b>{difference.toFixed(1)} m</b> from the stop.
      </p>
      <small>
        Assumes constant braking at {deceleration(wet)} m/s². Device timing and real stopping
        distances vary.
      </small>
    </>
  )
}
export function Practice({
  close,
  dark,
  initialWet,
}: {
  close: () => void
  dark: boolean
  initialWet: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const action = useRef<HTMLButtonElement>(null)
  const [speed, choose] = useState<number>(48)
  const [wet, surface] = useState(initialWet)
  const [phase, enter] = useState<Phase>('setup')
  const [ready, setReady] = useState(false)
  const prepared = useRef(() => setReady(true))
  const [delay, setDelay] = useState(0)
  const [reaction, setReaction] = useState(0)
  const cueAt = useRef(0)
  const lowFps = useRef(false)
  const [motion, update] = useState({ gap: crossingDistance, kph: speed })
  const reduced = useRef(matchMedia('(prefers-reduced-motion: reduce)').matches)
  const live = phase === 'wait' || phase === 'cue' || phase === 'braking'
  useEffect(() => {
    const el = dialog.current
    const trigger = document.activeElement
    el?.showModal()
    const hide = () => {
      if (document.hidden)
        enter((p) => (p === 'wait' || p === 'cue' || p === 'braking' ? 'setup' : p))
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      el?.close()
      document.removeEventListener('visibilitychange', hide)
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus({ preventScroll: true })
    }
  }, [])
  useLayoutEffect(() => {
    if (phase === 'wait' || phase === 'result' || phase === 'early' || phase === 'missed')
      action.current?.focus({ preventScroll: true })
    dialog.current?.scrollTo(0, 0)
    dialog.current?.querySelector('.practiceSheet')?.scrollTo(0, 0)
    if (!live) return
    // Each phase has its own origin. Rendering the approach may run slowly.
    // Never count a late frame in the lead-in as part of the user's reaction.
    const start = performance.now()
    if (phase === 'cue') cueAt.current = start
    let id = 0
    let previous = 0
    function frame() {
      const t = elapsed(start)
      if (phase === 'wait') {
        if (t - previous > 0.11) lowFps.current = true
        previous = t
        if (t >= delay) {
          update({ gap: crossingDistance, kph: speed })
          enter('cue')
          return
        }
        if (!reduced.current) {
          const remaining = lowFps.current ? 0 : delay - t
          const gap = crossingDistance + (remaining * speed) / 3.6
          update((previous) => (previous.gap === gap ? previous : { gap, kph: speed }))
        }
      } else if (phase === 'cue') {
        const gap = crossingDistance - (t * speed) / 3.6
        if (gap <= 0) {
          enter('missed')
          return
        }
        if (!reduced.current && !lowFps.current) update({ gap, kph: speed })
      } else {
        const now = brakingMotion(speed, wet, reaction, t)
        if (now.stopped || now.gap <= 0 || reduced.current) {
          enter('result')
          return
        }
        update(now)
      }
      id = requestAnimationFrame(frame)
    }
    id = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(id)
  }, [phase, speed, wet, delay, reaction, live])
  function brake(stamp: number) {
    if (phase === 'wait') {
      enter('early')
      return
    }
    if (phase !== 'cue') return
    // A delayed input can be dispatched after the cue appears even if
    // the rider pressed before it. Score that as an early press.
    if (stamp < cueAt.current) {
      enter('early')
      return
    }
    const seconds = (stamp - cueAt.current) / 1000
    if ((seconds * speed) / 3.6 >= crossingDistance) {
      enter('missed')
      return
    }
    setReaction(seconds)
    enter('braking')
  }
  function begin() {
    lowFps.current = false
    const lead = 1.7 + Math.random() * 2.5
    setDelay(lead)
    update({
      gap: reduced.current ? crossingDistance : crossingDistance + (lead * speed) / 3.6,
      kph: speed,
    })
    enter('wait')
  }
  const result = phase === 'result'
  const setup = phase === 'setup'
  const gap = live ? motion.gap : result ? 0 : crossingDistance
  return (
    <dialog
      ref={dialog}
      aria-label="Brake practice"
      onClose={close}
      className="practice"
      data-live={live}
      onKeyDown={(e) => {
        if (live && e.code === 'Space' && !(e.target as Element).closest('.leavePractice')) {
          e.preventDefault()
          if (!e.repeat) brake(e.timeStamp)
        }
      }}
    >
      <div className="practiceRoad">
        <Road
          speed={live ? motion.kph : speed}
          reviewTime={result ? reaction : undefined}
          gap={gap}
          wet={wet}
          dark={dark}
          moving={live && !reduced.current}
          prepared={prepared.current}
        />
      </div>
      <div className="practiceTitle">
        <img src="./mark.svg" alt="" /> RoadRelay <span>Brake practice</span>
      </div>
      <button type="button" className="leavePractice" onClick={close} aria-label="Close practice">
        <X />
      </button>
      {live ? (
        <div className="ridingTest" data-phase={phase}>
          <div className="cue" role="status">
            <Footprints />
            <div>
              <strong>
                {phase === 'wait' ? 'Watch for the cue' : phase === 'cue' ? 'Brake now' : 'Braking'}
              </strong>
              <span>
                {phase === 'wait'
                  ? `${speed} km/h · ${wet ? 'Wet road' : 'Dry road'}`
                  : phase === 'cue'
                    ? 'Crossing ahead · 42 m at cue'
                    : 'Slowing to a stop'}
              </span>
            </div>
          </div>
          <button
            ref={action}
            type="button"
            className="brakePad"
            disabled={phase === 'braking'}
            onPointerDown={(e) => {
              if (e.button === 0 && e.isPrimary) brake(e.timeStamp)
            }}
            onClick={(e) => {
              if (!e.detail) brake(e.timeStamp)
            }}
          >
            Brake <kbd>Space</kbd>
          </button>
        </div>
      ) : (
        <div className="practiceSheet" data-result={result}>
          <div className="practiceText">
            <div className="practiceTag">
              <Timer />
              {result ? 'Your stop' : 'Crossing drill'} <i /> Simulation
            </div>
            {result ? (
              <Review speed={speed} time={reaction} wet={wet} />
            ) : (
              <>
                <h2>
                  {setup ? (
                    <>
                      Stop before
                      <br /> the crossing<span>.</span>
                    </>
                  ) : phase === 'early' ? (
                    'Too soon.'
                  ) : (
                    'Crossing reached.'
                  )}
                </h2>
                <p>
                  {!setup && `${feedback[phase]} `}When you see <strong>Brake now</strong>, tap
                  Brake or press the space bar. You’ll have <strong>42 metres</strong> to stop.
                </p>
                <fieldset className="practiceChoices" aria-label="Approach speed">
                  {practiceSpeeds.map((k) => (
                    <button
                      type="button"
                      key={k}
                      aria-pressed={k === speed}
                      onClick={() => choose(k)}
                    >
                      {k} km/h
                    </button>
                  ))}
                </fieldset>
                <fieldset className="practiceChoices" aria-label="Road surface">
                  <button type="button" aria-pressed={!wet} onClick={() => surface(false)}>
                    <Sun />
                    Dry
                  </button>
                  <button type="button" aria-pressed={wet} onClick={() => surface(true)}>
                    <CloudRain />
                    Wet
                  </button>
                </fieldset>
              </>
            )}
            <div className="practiceActions">
              <button
                type="button"
                className="beginRun"
                ref={action}
                disabled={!ready}
                onClick={begin}
              >
                {!ready ? 'Preparing road…' : setup ? 'Start practice' : 'Try again'}
                {setup ? <ArrowRight /> : <RotateCcw />}
              </button>
              {result && (
                <button type="button" className="settings" onClick={() => enter('setup')}>
                  Change setup
                </button>
              )}
            </div>
            {!result && <small>For stationary use only. Your ride stays paused.</small>}
          </div>
        </div>
      )}
    </dialog>
  )
}

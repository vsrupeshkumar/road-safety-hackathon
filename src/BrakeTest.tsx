import { useEffect, useState } from 'react'
import { Motorbike, Pause, Play, RotateCcw } from 'lucide-react'
import { brakeFrame, reactionSeconds, stopping } from './engine.ts'

function TestLane({
  speed,
  wet,
  time,
  scale,
  profile,
}: {
  speed: number
  wet: boolean
  time: number
  scale: number
  profile?: string
}) {
  const { metres, kph, phase } = brakeFrame(speed, wet, time)
  const distance = stopping(speed, wet)
  const reaction = Math.min(metres, (speed / 3.6) * reactionSeconds)
  return (
    <div className="testLane">
      <div className="laneSummary">
        <b>{speed} km/h</b>
        <span>
          {phase}
          {phase === 'Braking' ? ` · ${Math.ceil(kph)} km/h` : ''}
        </span>
        <strong>{phase === 'Stopped' ? distance : Math.floor(metres)} m</strong>
      </div>
      <div className="asphalt">
        <div className="run">
          <i className="reactionPath" style={{ width: `${(reaction / scale) * 100}%` }} />
          <i
            className="brakingPath"
            style={{
              width: `${((metres - reaction) / scale) * 100}%`,
              left: `${(reaction / scale) * 100}%`,
            }}
          />
          <i
            className="stopLine"
            style={{ left: `${(brakeFrame(speed, wet, Infinity).metres / scale) * 100}%` }}
          />
          <div className="testBike" style={{ left: `${(metres / scale) * 100}%` }}>
            {profile ? <img src={profile} alt="" /> : <Motorbike />}
          </div>
        </div>
      </div>
    </div>
  )
}

export function BrakeTest({ speed, target, wet }: { speed: number; target: number; wet: boolean }) {
  const [profile, setProfile] = useState<string>()
  const duration = brakeFrame(speed, wet, 0).duration
  const [time, setTime] = useState(duration)
  const [playing, play] = useState(false)
  const [ran, setRan] = useState(false)
  const end = time >= duration
  const scale = Math.ceil(stopping(speed, wet) / 5) * 5
  useEffect(() => {
    let active = true
    import('./scene/profile.ts')
      .then(({ sideView }) => {
        if (active) setProfile(sideView())
      })
      .catch(() => {
        /* Keep the vector marker on devices without WebGL. */
      })
    return () => {
      active = false
    }
  }, [])
  useEffect(() => {
    if (!playing) return
    let prev = performance.now()
    let frame = 0
    const tick = (t: number) => {
      const delta = Math.max(0, (t - prev) / 1000)
      prev = t
      setTime((now) => Math.min(duration, now + delta))
      frame = requestAnimationFrame(tick)
    }
    const visibility = () => {
      if (document.hidden) play(false)
    }
    document.addEventListener('visibilitychange', visibility)
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [playing, duration])
  useEffect(() => {
    if (end) play(false)
  }, [end])
  function toggle() {
    if (end) setTime(0)
    setRan(true)
    play(!playing)
  }
  const times = target < speed ? [speed, target] : [speed]
  return (
    <section className="testTrack" aria-label="Stopping distance comparison">
      <div className="trackHead">
        <b>Stopping distance</b>
        <span>
          <i />
          Reaction
        </span>
        <span>
          <i />
          Braking
        </span>
      </div>
      {times.map((value) => (
        <TestLane key={value} speed={value} wet={wet} time={time} scale={scale} profile={profile} />
      ))}
      <div className="trackControl">
        <button type="button" onClick={toggle}>
          {playing ? (
            <Pause fill="currentColor" />
          ) : end && ran ? (
            <RotateCcw />
          ) : (
            <Play fill="currentColor" />
          )}
          {playing ? 'Pause' : end ? (ran ? 'Replay test' : 'Run test') : 'Resume'}
        </button>
        <input
          type="range"
          min="0"
          step="any"
          max={duration}
          value={time}
          aria-label="Brake test time"
          aria-valuetext={`${time.toFixed(1)} seconds`}
          onChange={(e) => {
            play(false)
            setTime(Number(e.target.value))
            setRan(true)
          }}
        />
        <span>{time.toFixed(1)} s</span>
      </div>
    </section>
  )
}

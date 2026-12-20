import { Volume2 } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { type Surface, preRide, shareMessage, sights, spoken } from './preride.ts'
import { useWeather } from './relay.ts'
import { ShareButton } from './ShareButton.tsx'

const levelWord = { green: 'Good', yellow: 'Careful', orange: 'Poor', red: 'Dangerous' }

export function PreRide() {
  const weather = useWeather(!navigator.onLine)
  const [sightId, setSightId] = useState('clear')
  const [picked, setPicked] = useState<Surface | undefined>()
  const [now, setNow] = useState(Date.now())
  const [lang, setLang] = useState<'en' | 'hi'>('en')
  const [said, setSaid] = useState('')
  const name = useId()
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(t)
  }, [])
  const w = weather.data
  const surface: Surface = picked ?? (w && w.rain > 0 ? 'wet' : 'dry')
  const sight = sights.find((s) => s.id === sightId) ?? sights[0]
  const c = preRide(sight.metres, surface, now)
  function speak() {
    if (!('speechSynthesis' in window))
      return setSaid('This browser cannot speak. Read the line above.')
    const u = new SpeechSynthesisUtterance(spoken(c, lang))
    u.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'
    speechSynthesis.cancel()
    speechSynthesis.speak(u)
    setSaid('')
  }
  return (
    <div className="page">
      <h1>Before you ride</h1>
      <p className="lede">
        Tell us what you can see. We work out the fastest speed at which you can still stop in time.
      </p>
      <section className="panel" aria-label="Conditions">
        <fieldset className="choices">
          <legend>How far can you see?</legend>
          {sights.map((s) => (
            <label key={s.id} className="choice">
              <input
                type="radio"
                name={name}
                checked={s.id === sightId}
                onChange={() => setSightId(s.id)}
              />
              <span>{s.label}</span>
            </label>
          ))}
        </fieldset>
        <fieldset className="seg" aria-label="Road surface">
          <legend className="srOnly">Road surface</legend>
          {(['dry', 'wet'] as const).map((x) => (
            <button key={x} type="button" aria-pressed={surface === x} onClick={() => setPicked(x)}>
              {x === 'dry' ? 'Dry road' : 'Wet road'}
            </button>
          ))}
        </fieldset>
        <p className="hint">
          {w
            ? `Live weather for Bhubaneswar: ${Math.round(w.temp)}°C, rain ${w.rain} mm, wind ${Math.round(w.wind)} km/h.${w.rain > 0 && !picked ? ' It is raining, so the road is set to wet.' : ''}`
            : 'No weather reading yet. Pick the road surface yourself.'}{' '}
          Weather data cannot see fog, so you tell us how far you can see.
        </p>
      </section>
      <section className="panel result" data-level={c.level} aria-label="Result" aria-live="polite">
        <p className="chip" data-level={c.level}>
          {levelWord[c.level]}
        </p>
        <h2>{c.headline}</h2>
        <p className="cap">
          Keep under <b>{c.cap} km/h</b>
        </p>
        <p className="hint">
          At {c.cap} km/h you need about {c.stopAtCap} m to stop. You can see {sight.metres} m, and
          we keep half of that free because what is ahead may be coming towards you.
        </p>
        <ul className="tips">
          {c.tips.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <div className="actions">
          <button type="button" className="btn dark" onClick={speak}>
            <Volume2 /> Say it aloud
          </button>
          <fieldset className="seg inline" aria-label="Language">
            <legend className="srOnly">Language</legend>
            <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>
              English
            </button>
            <button type="button" aria-pressed={lang === 'hi'} onClick={() => setLang('hi')}>
              हिन्दी
            </button>
          </fieldset>
          <ShareButton label="Share with my group" text={() => shareMessage(c, sight, surface)} />
        </div>
        <p role="status" className="hint">
          {said}
        </p>
      </section>
      <p className="hint">
        The stopping model assumes a reaction time of {sight.metres <= 200 ? 2 : 1.5} seconds and
        tyre grip of {surface === 'wet' ? '0.3' : '0.55'}. They are assumptions, not measurements of
        your bike. This is a guide, not a guarantee.
      </p>
    </div>
  )
}

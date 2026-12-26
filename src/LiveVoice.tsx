import { Bike, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { type Input, listen, type Message, silent, words } from './liveVoice.ts'
import { time } from './Panels.tsx'
import { type Language, languages } from './preferences.ts'
import { canSpeak, chooseVoice, phoneVoices, speak, type VoiceCheck } from './speaker.ts'

function useVoices(lang: Language): VoiceCheck {
  const [voices, set] = useState(phoneVoices)
  useEffect(() => {
    if (!canSpeak()) return
    // Android and Chrome fill this list some time after the page opens.
    const refresh = () => set(phoneVoices())
    refresh()
    speechSynthesis.addEventListener?.('voiceschanged', refresh)
    return () => speechSynthesis.removeEventListener?.('voiceschanged', refresh)
  }, [])
  return canSpeak() ? chooseVoice(voices, lang).check : { state: 'none', lang }
}

/** A locked screen suspends the page, and with it GPS and voice. */
function useScreenOn(wanted: boolean) {
  const [held, set] = useState(false)
  useEffect(() => {
    if (!wanted || !navigator.wakeLock) return
    let lock: WakeLockSentinel | undefined
    let live = true
    async function hold() {
      if (document.hidden) return
      try {
        const next = await navigator.wakeLock.request('screen')
        if (!live) return void next.release()
        lock = next
        set(true)
        next.addEventListener('release', () => live && set(false))
      } catch {
        if (live) set(false)
      }
    }
    hold()
    document.addEventListener('visibilitychange', hold)
    return () => {
      live = false
      document.removeEventListener('visibilitychange', hold)
      lock?.release().catch(() => {})
      set(false)
    }
  }, [wanted])
  return held
}

export function useLiveVoice(lang: Language, active: boolean, input: Omit<Input, 'now'>, now: number) {
  const [on, turn] = useState(false)
  const [last, setLast] = useState<{ text: string; at: number }>()
  const [failed, fail] = useState(false)
  const memory = useRef(silent)
  const check = useVoices(lang)
  const screen = useScreenOn(on && active)
  const current = useRef(input)
  current.current = input
  function utter(message: Message | 'on') {
    const text = words(message, check.lang)
    setLast({ text, at: Date.now() })
    speak(text, check.lang, (result) => fail(result === 'failed'))
    // Felt through a glove or a mount when the road is loud. Android only.
    if (message !== 'on' && message.kind === 'hazard') navigator.vibrate?.([300, 120, 300])
  }
  const say = useRef(utter)
  say.current = utter
  // A new language is tried out at once, so the rider hears it before setting off.
  const tried = useRef(lang)
  useEffect(() => {
    if (tried.current === lang) return
    tried.current = lang
    fail(false)
    if (on) say.current('on')
  }, [lang, on])
  useEffect(() => {
    if (!active) memory.current = silent
  }, [active])
  // Evaluate on every new fix and once a second, so that a missing fix is noticed too.
  const { fixAt } = input
  useEffect(() => {
    if (!on || !active) return
    const heard = listen(memory.current, { ...current.current, now: Date.now() })
    memory.current = heard.memory
    if (heard.say) say.current(heard.say)
  }, [on, active, now, fixAt])
  useEffect(
    () => () => {
      if (canSpeak()) speechSynthesis.cancel()
    },
    [],
  )
  return {
    on,
    last,
    failed,
    check,
    screen,
    /** Must run inside a tap: phones only allow sound after one. */
    start() {
      memory.current = silent
      turn(true)
      utter('on')
    },
    stop() {
      turn(false)
      if (canSpeak()) speechSynthesis.cancel()
    },
  }
}

const native = (lang: Language) => languages.find(([l]) => l === lang)?.[1]
function voiceNote(check: VoiceCheck, failed: boolean, lang: Language) {
  if (check.state === 'none') return 'This phone cannot speak here. Do not rely on voice.'
  if (failed) return 'The phone did not speak. Check its volume and try again.'
  if (check.state === 'english') return `No ${native(lang)} voice on this phone. It speaks English.`
  if (check.state === 'needs-data')
    return 'Needs data to speak. For offline rides, download this voice in the phone’s settings.'
  if (check.state === 'unknown') return 'Not listed by this phone. Listen for the first line.'
  return 'Ready. Works without data.'
}

export function LiveVoice({
  voice,
  lang,
  setLang,
  locked,
  canWarn,
  riding,
  ride,
}: {
  voice: ReturnType<typeof useLiveVoice>
  lang: Language
  setLang: (lang: Language) => void
  /** Moving on a real ride. Voice can still be turned off. */
  locked: boolean
  /** In a group, so there can be reports to speak. */
  canWarn: boolean
  riding: boolean
  /** Starts the test ride. Missing while GPS is in use. */
  ride?: () => void
}) {
  const { on, last } = voice
  return (
    <section className="liveVoice" aria-labelledby="liveVoiceTitle">
      <div className="between">
        <h2 id="liveVoiceTitle">Spoken warnings</h2>
        <button
          type="button"
          className={`btn ${on ? '' : 'dark'}`}
          aria-pressed={on}
          disabled={!on && locked}
          onClick={on ? voice.stop : voice.start}
        >
          {on ? <Volume2 /> : <VolumeX />}
          {on ? 'Voice on' : 'Turn voice on'}
        </button>
      </div>
      <p>
        Eyes stay on the road. The phone says what is ahead, and it also says when it cannot warn
        you.
      </p>
      <fieldset className="seg">
        <legend className="srOnly">Voice language</legend>
        {languages.map(([l, name]) => (
          <button
            type="button"
            key={l}
            lang={l}
            aria-pressed={l === lang}
            disabled={locked}
            onClick={() => setLang(l)}
          >
            {name}
          </button>
        ))}
      </fieldset>
      {on && (
        <dl>
          <div>
            <dt>Voice</dt>
            <dd>{voiceNote(voice.check, voice.failed, lang)}</dd>
          </div>
          <div>
            <dt>Screen</dt>
            <dd>
              {voice.screen
                ? 'Stays on while GPS runs.'
                : 'May lock. If it does, warnings stop. Set it to stay on.'}
            </dd>
          </div>
          {!canWarn && !riding && (
            <div>
              <dt>Reports</dt>
              <dd>None. Join a group first, or there is nothing to speak.</dd>
            </div>
          )}
          {last && (
            <div>
              <dt>Last said</dt>
              <dd className="lastSaid">
                <q lang={voice.check.lang}>{last.text}</q> {time(last.at)}
              </dd>
            </div>
          )}
        </dl>
      )}
      {ride && (
        <button type="button" className="btn wide" onClick={ride}>
          <Bike />
          Hear a test ride, 68 s
        </button>
      )}
    </section>
  )
}

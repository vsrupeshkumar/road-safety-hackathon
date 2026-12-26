// The phone's own text-to-speech. Voices differ from phone to phone, and some need data,
// so the app looks before the ride and says what it found.
import type { Language } from './preferences.ts'

export const voiceTag = { en: 'en-IN', hi: 'hi-IN', or: 'or-IN', ta: 'ta-IN' } as const
export const canSpeak = () =>
  typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined'

type Voice = Pick<SpeechSynthesisVoice, 'lang' | 'localService'>
export type VoiceCheck =
  | { state: 'offline' | 'needs-data' | 'unknown' | 'none'; lang: Language }
  /** The phone lacks the chosen language. It speaks English instead. */
  | { state: 'english'; lang: 'en' }

const inLanguage = <V extends Voice>(voices: readonly V[], lang: Language) => {
  const all = voices.filter((v) => v.lang.toLowerCase().replace('_', '-').split('-')[0] === lang)
  const indian = all.filter((v) => /[-_]in$/i.test(v.lang))
  // A voice stored on the phone still works without data. Prefer it to a nicer remote one.
  return (
    indian.find((v) => v.localService) ?? all.find((v) => v.localService) ?? indian[0] ?? all[0]
  )
}
export function chooseVoice<V extends Voice>(
  voices: readonly V[],
  lang: Language,
): { check: VoiceCheck; voice?: V } {
  // Some phones list no voices and still speak. Only an utterance that starts proves it.
  if (!voices.length) return { check: { state: 'unknown', lang } }
  const voice = inLanguage(voices, lang)
  if (voice) return { check: { state: voice.localService ? 'offline' : 'needs-data', lang }, voice }
  const english = inLanguage(voices, 'en')
  return english
    ? { check: { state: 'english', lang: 'en' }, voice: english }
    : { check: { state: 'none', lang } }
}
export const phoneVoices = () => (canSpeak() ? (speechSynthesis.getVoices?.() ?? []) : [])

export function speak(
  text: string,
  lang: Language,
  heard?: (result: 'started' | 'failed') => void,
) {
  if (!canSpeak()) {
    heard?.('failed')
    return false
  }
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  const { voice } = chooseVoice(phoneVoices(), lang)
  u.lang = voice?.lang ?? voiceTag[lang]
  if (voice) u.voice = voice
  if (heard) {
    // Some engines never answer. Silence for two seconds counts as a failure.
    let done = false
    const settle = (result: 'started' | 'failed') => {
      if (done) return
      done = true
      clearTimeout(timer)
      heard(result)
    }
    const timer = setTimeout(() => settle('failed'), 2000)
    u.onstart = () => settle('started')
    u.onerror = (e) => {
      // The next line cut this one off. That says nothing about the phone.
      if (e?.error === 'canceled' || e?.error === 'interrupted') {
        done = true
        clearTimeout(timer)
      } else settle('failed')
    }
  }
  speechSynthesis.speak(u)
  return true
}

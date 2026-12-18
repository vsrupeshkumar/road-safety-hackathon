import { useState } from 'react'

export type Language = 'en' | 'hi' | 'or'
export function usePreference<T extends string>(name: string, options: readonly T[]) {
  const key = `roadrelay:${name}`
  const [choice, change] = useState<T>(() => {
    try {
      const stored = localStorage.getItem(key)
      return options.find((t) => t === stored) ?? options[0]
    } catch {
      return options[0]
    }
  })
  return [
    choice,
    (value: T) => {
      change(value)
      try {
        localStorage.setItem(key, value)
      } catch {
        /* Preference stays in memory. */
      }
    },
  ] as const
}
export const riderText = {
  en: {
    Pothole: 'Pothole ahead',
    'Blind crossing': 'Crossing ahead',
    'Loose gravel': 'Loose gravel',
    slow: 'Slow down',
    clear: 'No confirmed hazards ahead',
    check: 'Are you OK?',
    ok: 'I’m OK',
    time: 'Time to hazard',
    leak: 'Check tyre pressure',
    end: 'Ride complete',
    inspect: 'Stopped for inspection',
    drill: 'Simulation only. No call will be placed.',
    play: 'Play replay',
    pause: 'Pause replay',
    brake: 'Time before braking',
    prepare: 'No reply creates an offline QR handoff.',
    close: 'Exit rider view',
  },
  hi: {
    Pothole: 'आगे गड्ढा है',
    'Blind crossing': 'आगे पैदल पार पथ है',
    'Loose gravel': 'आगे बजरी है',
    slow: 'गति कम करें',
    clear: 'आगे कोई पुष्ट खतरा नहीं है',
    check: 'क्या आप ठीक हैं?',
    ok: 'मैं ठीक हूँ',
    time: 'खतरे तक समय',
    leak: 'टायर का दबाव जाँचें',
    end: 'यात्रा पूरी हुई',
    inspect: 'जाँच के लिए रुके हैं',
    drill: 'यह अभ्यास है। कॉल नहीं किया जाएगा।',
    play: 'रीप्ले चलाएँ',
    pause: 'रीप्ले रोकें',
    brake: 'ब्रेक लगाने तक का समय',
    prepare: 'जवाब न मिलने पर ऑफ़लाइन QR कोड बनेगा।',
    close: 'वापस जाएँ',
  },
  or: {
    Pothole: 'ଆଗରେ ଖାଲ ଅଛି',
    'Blind crossing': 'ଆଗରେ ରାସ୍ତା ପାର ହେବା ସ୍ଥାନ',
    'Loose gravel': 'ଆଗରେ ଗୋଡ଼ି ଅଛି',
    slow: 'ବେଗ କମାନ୍ତୁ',
    clear: 'ଆଗରେ କୌଣସି ବିପଦ ନିଶ୍ଚିତ ହୋଇନାହିଁ',
    check: 'ଆପଣ ଠିକ୍ ଅଛନ୍ତି କି?',
    ok: 'ମୁଁ ଠିକ୍ ଅଛି',
    time: 'ବିପଦ ପର୍ଯ୍ୟନ୍ତ ସମୟ',
    leak: 'ଟାୟାର ଚାପ ଯାଞ୍ଚ କରନ୍ତୁ',
    end: 'ଯାତ୍ରା ଶେଷ ହେଲା',
    inspect: 'ଯାଞ୍ଚ ପାଇଁ ଅଟକିଛି',
    drill: 'ଏହା କେବଳ ଅଭ୍ୟାସ। କଲ୍ କରାଯିବ ନାହିଁ।',
    play: 'ରିପ୍ଲେ ଚଲାନ୍ତୁ',
    pause: 'ରିପ୍ଲେ ରୋକନ୍ତୁ',
    brake: 'ବ୍ରେକ୍ ଲଗାଇବା ପୂର୍ବରୁ ସମୟ',
    prepare: 'ଉତ୍ତର ନ ମିଳିଲେ ଏକ ଅଫଲାଇନ୍ QR କୋଡ୍ ତିଆରି ହେବ।',
    close: 'ଫେରନ୍ତୁ',
  },
}

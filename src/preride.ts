// Pre-ride check: turn how far you can see, the road surface and the time of day into a
// safe-speed cap using braking physics. The numbers below are assumptions, written down so
// they can be argued with. Nothing here is validated against crashes.

export type Surface = 'dry' | 'wet'
export type Sight = { id: string; label: string; metres: number }

// What a rider can honestly judge by eye. Nobody knows "143 m", so the choices are landmarks.
export const sights: Sight[] = [
  { id: 'clear', label: 'Clear. I can see the far end of the road', metres: 1000 },
  { id: 'haze', label: 'Hazy. Far lights look soft', metres: 500 },
  { id: 'mist', label: 'Mist. The next flyover is hard to see', metres: 200 },
  { id: 'fog', label: 'Fog. I can see about two bus lengths of road, no more', metres: 100 },
  { id: 'dense', label: 'Dense fog. The car ahead vanishes', metres: 50 },
]

// Friction between tyre and road. Two-wheelers brake gently on wet tarmac, so wet is low.
export const friction: Record<Surface, number> = { dry: 0.55, wet: 0.3 }
// Time to notice and start braking. Slower in poor light or fog.
export function reaction(metres: number, night: boolean) {
  return metres <= 200 || night ? 2 : 1.5
}
const g = 9.81

export function stoppingMetres(kmh: number, surface: Surface, seconds: number) {
  const u = kmh / 3.6
  return u * seconds + (u * u) / (2 * friction[surface] * g)
}

// Never advise above 80: visibility is not the only limit on a two-wheeler, posted limits still apply.
const ceiling = 80
// Fastest speed whose stopping distance fits inside half the visible road. Half, because
// whatever is ahead may be coming towards you.
export function safeKmh(metres: number, surface: Surface, night: boolean) {
  const mu = friction[surface] * g
  const t = reaction(metres, night)
  const room = metres / 2
  const u = mu * (-t + Math.sqrt(t * t + (2 * room) / mu))
  return Math.min(ceiling, Math.max(10, Math.floor((u * 3.6) / 5) * 5))
}

export type Level = 'green' | 'yellow' | 'orange' | 'red'
export function levelOf(metres: number): Level {
  if (metres >= 1000) return 'green'
  if (metres >= 500) return 'yellow'
  if (metres >= 200) return 'orange'
  return 'red'
}

export function isNight(ms: number) {
  // India has no daylight saving, so IST is a fixed +5:30.
  const h = new Date(ms + 19800000).getUTCHours()
  return h >= 19 || h < 6
}

export type Check = {
  level: Level
  cap: number
  stopAtCap: number
  stopAt50: number
  headline: string
  tips: string[]
}

export function preRide(metres: number, surface: Surface, now: number): Check {
  const night = isNight(now)
  const cap = safeKmh(metres, surface, night)
  const t = reaction(metres, night)
  const level = levelOf(metres)
  const tips: string[] = []
  if (level !== 'green') tips.push('Low beam and hazard lights on. High beam throws glare back.')
  if (metres <= 200) tips.push('Keep a gap of at least four seconds. Do not overtake.')
  if (metres <= 100) tips.push('If you can wait, wait. Leave when you can see further.')
  if (surface === 'wet')
    tips.push('Brake early and softly. Painted lines and manhole covers are slick.')
  if (night) tips.push('Wear something bright. Walkers and parked vehicles show up late at night.')
  if (!tips.length) tips.push('Good to go. Check again if the air changes on your route.')
  const headline =
    level === 'green'
      ? 'Good to ride'
      : level === 'yellow'
        ? 'Ride with care'
        : level === 'orange'
          ? 'Slow down. Visibility is poor'
          : 'Dangerous. Think about waiting'
  return {
    level,
    cap,
    stopAtCap: Math.round(stoppingMetres(cap, surface, t)),
    stopAt50: Math.round(stoppingMetres(50, surface, t)),
    headline,
    tips,
  }
}

// What the phone reads aloud. Plain words, short, in the rider's language.
export function spoken(c: Check, lang: 'en' | 'hi') {
  if (lang === 'hi')
    return `${
      c.level === 'green'
        ? 'सफर के लिए ठीक है।'
        : c.level === 'yellow'
          ? 'सावधानी से चलाइए।'
          : c.level === 'orange'
            ? 'धीरे चलाइए। दिखाई कम दे रहा है।'
            : 'खतरनाक है। हो सके तो रुक जाइए।'
    } अधिकतम रफ्तार ${c.cap} किलोमीटर प्रति घंटा।`
  return `${c.headline}. Keep under ${c.cap} kilometres an hour.`
}

export function shareMessage(c: Check, sight: Sight, surface: Surface) {
  return `Ride check: ${c.headline}. I can see about ${sight.metres} m and the road is ${surface}. Keep under ${c.cap} km/h. Stopping at that speed takes about ${c.stopAtCap} m. Made with RoadRelay.`
}

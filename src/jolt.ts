// Bump detection from phone motion. Orientation does not matter: gravity is
// tracked per axis and the vertical part of the remaining motion is what counts.
export type Vec = readonly [number, number, number]
export type Jolt = { t: number; peak: number; ratio: number }

export const joltConfig = {
  minSpeedKph: 8, // below this the rider is walking or in stop-go traffic
  windowMs: 5000, // road-noise baseline length
  warmupMs: 1000, // let the gravity estimate settle before judging
  gravityTauMs: 800,
  ratio: 4, // a jolt must be this many times the recent road noise
  noiseFloor: 0.3, // m/s². Keeps a perfectly smooth road from making tiny bumps look big
  minPeak: 3, // m/s². Absolute size below which nobody feels a bump
  cooldownMs: 1500, // a double hit on one pothole counts once
} as const

export class JoltDetector {
  private g: [number, number, number] | undefined
  private lastT: number | undefined
  private firstT: number | undefined
  private lastJolt = -Infinity
  private recent: { t: number; v: number }[] = []
  /** Vertical acceleration after gravity removal, m/s². Positive is up. */
  vertical = 0

  private readonly config: typeof joltConfig
  constructor(config: typeof joltConfig = joltConfig) {
    this.config = config
  }

  noise() {
    if (!this.recent.length) return this.config.noiseFloor
    const energy = this.recent.reduce((s, r) => s + r.v * r.v, 0) / this.recent.length
    return Math.max(this.config.noiseFloor, Math.sqrt(energy))
  }

  update(t: number, a: Vec, kph: number | null): Jolt | null {
    if (!Number.isFinite(t) || a.some((n) => !Number.isFinite(n))) return null
    if (this.lastT != null && t <= this.lastT) return null
    const dt = this.lastT == null ? 0 : t - this.lastT
    this.lastT = t
    this.firstT ??= t
    const g: [number, number, number] = this.g ?? [a[0], a[1], a[2]]
    this.g = g
    const alpha = dt ? 1 - Math.exp(-dt / this.config.gravityTauMs) : 0
    for (let i = 0; i < 3; i++) g[i] += alpha * (a[i] - g[i])
    const mag = Math.hypot(...g) || 1
    this.vertical = ((a[0] - g[0]) * g[0] + (a[1] - g[1]) * g[1] + (a[2] - g[2]) * g[2]) / mag
    const peak = Math.abs(this.vertical)
    const baseline = this.noise()
    const warm = t - this.firstT >= this.config.warmupMs
    const moving = kph != null && kph >= this.config.minSpeedKph
    let found: Jolt | null = null
    if (
      warm &&
      moving &&
      peak >= this.config.minPeak &&
      peak >= this.config.ratio * baseline &&
      t - this.lastJolt >= this.config.cooldownMs
    ) {
      this.lastJolt = t
      found = { t, peak, ratio: peak / baseline }
    }
    // The baseline excludes jolts so a rough patch cannot hide the next one.
    if (!found) this.recent.push({ t, v: this.vertical })
    while (this.recent.length && t - this.recent[0].t > this.config.windowMs) this.recent.shift()
    return found
  }
}

export type Detected = {
  id: string
  /** Wall-clock observation time of the jolt, ms. Kept through review and filing. */
  at: number
  /** Corridor position from fixes near `at`, or null while pending or uncertain. */
  m: number | null
  kph: number
  peak: number
  located: 'pending' | 'nearest' | 'interpolated' | 'uncertain'
}
export const keepMs = 15 * 60000
// A filed bump keeps its observation time, so it ages from the moment it was felt.
// The inbox drops it once that age reaches the 15-minute vote lifetime.
export const fresh = (items: Detected[], now: number) => items.filter((d) => now - d.at < keepMs)

// Exposure-normalised rates with gamma–Poisson (empirical Bayes) smoothing. Experimental.
export type Exposure = { id: string; events: number; exposure: number }

export function smoothedRates(rows: Exposure[]) {
  const total = rows.reduce((s, r) => s + r.events, 0)
  const exposure = rows.reduce((s, r) => s + r.exposure, 0)
  const mean = exposure ? total / exposure : 0
  // Method-of-moments prior strength; floor keeps it defined when variance is small.
  const raw = rows.filter((r) => r.exposure > 0).map((r) => r.events / r.exposure)
  const varRaw = raw.reduce((s, x) => s + (x - mean) ** 2, 0) / Math.max(1, raw.length - 1)
  const meanExposure = exposure / Math.max(1, rows.length)
  const between = Math.max(1e-9, varRaw - mean / Math.max(1e-9, meanExposure))
  const shape = mean ** 2 / between
  const rateParam = mean / between
  return rows.map((r) => ({
    id: r.id,
    raw: r.exposure ? r.events / r.exposure : null,
    smoothed: (shape + r.events) / (rateParam + r.exposure),
  }))
}

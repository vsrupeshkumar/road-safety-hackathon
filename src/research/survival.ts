// Kaplan–Meier estimate of how long hazards stay reported, with right censoring. Experimental.
export type Lifetime = { durationMin: number; ended: boolean } // ended=false: still present at last look

export function kaplanMeier(rows: Lifetime[]) {
  const times = [...new Set(rows.filter((r) => r.ended).map((r) => r.durationMin))].sort((a, b) => a - b)
  let s = 1
  const curve: { t: number; survival: number; atRisk: number; events: number }[] = []
  for (const t of times) {
    const atRisk = rows.filter((r) => r.durationMin >= t).length
    const events = rows.filter((r) => r.ended && r.durationMin === t).length
    s *= 1 - events / atRisk
    curve.push({ t, survival: s, atRisk, events })
  }
  const median = curve.find((c) => c.survival <= 0.5)?.t ?? null
  return { curve, median }
}

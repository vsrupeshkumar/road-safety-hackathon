// Change detection on per-interval report counts. Experimental.

/** One-sided Poisson CUSUM for an increase from rate0 to rate1 per interval. Returns alarm indices. */
export function poissonCusum(counts: number[], rate0: number, rate1: number, h = 4) {
  const k = Math.log(rate1 / rate0)
  const drift = rate1 - rate0
  let s = 0
  const alarms: number[] = []
  counts.forEach((x, i) => {
    s = Math.max(0, s + x * k - drift)
    if (s >= h) {
      alarms.push(i)
      s = 0
    }
  })
  return alarms
}

/** Page–Hinkley test for a drop in mean (e.g. a repaired hazard stops being reported). */
export function pageHinkleyDrop(xs: number[], delta = 0.1, lambda = 3) {
  let mean = 0
  let m = 0
  let max = 0
  for (let i = 0; i < xs.length; i++) {
    mean += (xs[i] - mean) / (i + 1)
    m += xs[i] - mean + delta
    max = Math.max(max, m)
    if (max - m > lambda) return i
  }
  return -1
}

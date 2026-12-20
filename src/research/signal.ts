// Signal helpers for bump detection research. Experimental.

/** Median absolute deviation, scaled to a normal standard deviation. */
export function mad(xs: number[]) {
  if (!xs.length) return 0
  const med = median(xs)
  return 1.4826 * median(xs.map((x) => Math.abs(x - med)))
}
export function median(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b)
  const n = s.length
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2
}

/** Multi-level Haar transform. Length must be a power of two. */
export function haar(xs: number[], levels: number) {
  let a = [...xs]
  const details: number[][] = []
  for (let l = 0; l < levels && a.length >= 2; l++) {
    const next: number[] = []
    const d: number[] = []
    for (let i = 0; i + 1 < a.length; i += 2) {
      next.push((a[i] + a[i + 1]) / Math.SQRT2)
      d.push((a[i] - a[i + 1]) / Math.SQRT2)
    }
    details.push(d)
    a = next
  }
  return { approx: a, details }
}
export function inverseHaar(approx: number[], details: number[][]) {
  let a = [...approx]
  for (let l = details.length - 1; l >= 0; l--) {
    const d = details[l]
    const out: number[] = []
    for (let i = 0; i < d.length; i++) out.push((a[i] + d[i]) / Math.SQRT2, (a[i] - d[i]) / Math.SQRT2)
    a = out
  }
  return a
}
/** Soft-threshold the detail coefficients with the universal threshold from the finest level. */
export function denoise(xs: number[], levels = 3) {
  const { approx, details } = haar(xs, levels)
  const sigma = mad(details[0] ?? [])
  const thr = sigma * Math.sqrt(2 * Math.log(Math.max(2, xs.length)))
  const shrunk = details.map((d) => d.map((c) => Math.sign(c) * Math.max(0, Math.abs(c) - thr)))
  return inverseHaar(approx, shrunk)
}

/** Second-order band-pass biquad (RBJ cookbook, constant 0 dB peak gain). */
export function bandPass(xs: number[], sampleHz: number, centreHz: number, q = 0.7) {
  const w = (2 * Math.PI * centreHz) / sampleHz
  const alpha = Math.sin(w) / (2 * q)
  const a0 = 1 + alpha
  const b0 = alpha / a0
  const b2 = -alpha / a0
  const a1 = (-2 * Math.cos(w)) / a0
  const a2 = (1 - alpha) / a0
  const out: number[] = []
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  for (const x of xs) {
    const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2
    out.push(y)
    x2 = x1
    x1 = x
    y2 = y1
    y1 = y
  }
  return out
}

/** Robust bump detector: |x - median| > k * MAD over a trailing window. */
export function robustPeaks(xs: number[], window = 128, k = 6, minAbs = 3, refractory = 20) {
  const hits: number[] = []
  let last = -Infinity
  for (let i = window; i < xs.length; i++) {
    const w = xs.slice(i - window, i)
    const med = median(w)
    const scale = Math.max(0.3, mad(w))
    const dev = Math.abs(xs[i] - med)
    if (dev >= minAbs && dev >= k * scale && i - last >= refractory) {
      hits.push(i)
      last = i
    }
  }
  return hits
}

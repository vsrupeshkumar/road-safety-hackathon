// Time-discounted Beta belief that a reported hazard is still present. Experimental.
export type Evidence = { at: number; present: boolean; weight?: number }
export const betaSettings = { halfLifeMs: 30 * 60000, priorPresent: 1, priorAbsent: 1 }

export function belief(evidence: Evidence[], now: number, o = betaSettings) {
  let a = o.priorPresent
  let b = o.priorAbsent
  for (const e of evidence) {
    if (e.at > now) continue
    const w = (e.weight ?? 1) * 0.5 ** ((now - e.at) / o.halfLifeMs)
    if (e.present) a += w
    else b += w
  }
  return { alpha: a, beta: b, mean: a / (a + b), lower90: betaQuantile(0.1, a, b) }
}

// Regularised incomplete beta via continued fraction (Lentz), then bisection.
function lnGamma(x: number): number {
  const c = [76.18009172947146, -86.5053203294168, 24.01409824083091, -1.231739572450155, 0.001208650973866179, -0.5395239384953e-5]
  let y = x
  const tmp = x + 5.5 - (x + 0.5) * Math.log(x + 5.5)
  let ser = 1.00000000019015
  for (const k of c) ser += k / ++y
  return -tmp + Math.log((2.506628274631 * ser) / x)
}
function cf(x: number, a: number, b: number) {
  const tiny = 1e-30
  let c = 1
  let d = 1 - ((a + b) * x) / (a + 1)
  d = 1 / (Math.abs(d) < tiny ? tiny : d)
  let h = d
  for (let m = 1; m <= 200; m++) {
    for (const num of [(m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m)), (-(a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1))]) {
      d = 1 + num * d
      d = 1 / (Math.abs(d) < tiny ? tiny : d)
      c = 1 + num / c
      if (Math.abs(c) < tiny) c = tiny
      h *= d * c
    }
  }
  return h
}
export function betaCdf(x: number, a: number, b: number) {
  if (x <= 0) return 0
  if (x >= 1) return 1
  const front = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x))
  return x < (a + 1) / (a + b + 2) ? (front * cf(x, a, b)) / a : 1 - (front * cf(1 - x, b, a)) / b
}
export function betaQuantile(p: number, a: number, b: number) {
  let lo = 0
  let hi = 1
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (betaCdf(mid, a, b) < p) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

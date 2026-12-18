export function validDrill(p, total, now = Date.now()) {
  return (
    p &&
    Object.keys(p).sort().join(',') === 'at,g,id,lean,m' &&
    typeof p.id === 'string' &&
    /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(p.id) &&
    Number.isSafeInteger(p.at) &&
    p.at > 0 &&
    p.at <= now + 60000 &&
    Number.isInteger(p.m) &&
    p.m >= 0 &&
    p.m <= total &&
    Number.isFinite(p.g) &&
    p.g >= 0 &&
    p.g <= 30 &&
    Number.isFinite(p.lean) &&
    Math.abs(p.lean) >= 60 &&
    Math.abs(p.lean) <= 180
  )
}

// OpenStreetMap via OpenFreeMap / OpenMapTiles, z14 tile coordinates. ODbL.
export type Point = [number, number]
export const road: Point[] = [
  [2281, 10548],
  [2490, 9926],
  [2533, 9803],
  [2641, 9584],
  [2746, 9404],
  [2846, 9256],
  [2999, 9078],
  [3188, 8901],
  [3400, 8747],
  [4170, 8256],
  [5338, 7504],
  [5927, 7124],
  [6847, 6522],
  [7641, 6016],
  [8223, 5629],
  [8472, 5503],
  [8566, 5463],
  [8741, 5406],
  [8938, 5360],
  [9170, 5335],
  [9384, 5336],
  [9770, 5368],
  [10943, 5471],
  [11850, 5553],
]
const world = 4096 * 2 ** 14
const metres = (40075016.7 * Math.cos((20.29 * Math.PI) / 180)) / world
export const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]) * metres
const marks = [0]
for (let i = 1; i < road.length; i++) marks.push(marks[i - 1] + distance(road[i - 1], road[i]))
export const lengthM = Math.floor(marks[marks.length - 1])
export const startM = 2810
export function position(m: number) {
  const end = Math.min(lengthM, Math.max(m, 0))
  const i = Math.max(
    1,
    marks.findIndex((v) => v >= end),
  )
  const t = (end - marks[i - 1]) / (marks[i] - marks[i - 1])
  const [x, y] = road[i - 1],
    dx = road[i][0] - x,
    dy = road[i][1] - y
  return {
    point: [x + t * dx, y + t * dy] as Point,
    angle: (Math.atan2(dy, dx) * 180) / Math.PI,
    i,
  }
}
export function location(m: number) {
  return coordinates(position(m).point)
}
export function coordinates([x, y]: Point) {
  const lon = ((x + 12096 * 4096) / world) * 360 - 180
  const lat =
    (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 7247 * 4096)) / world))) * 180) / Math.PI
  return [lat, lon].map((n) => n.toFixed(5)).join(', ')
}
export const sector = (m: number) =>
  m < 900
    ? 'Baramunda'
    : m < 1700
      ? 'Fire Station Square'
      : m < 3360
        ? 'Nayapalli'
        : m < 4360
          ? 'Jayadev Vihar'
          : m < 5280
            ? 'Acharya Vihar'
            : 'Vani Vihar'
export const km = (m: number) => `${(m / 1000).toFixed(1)} km`
export const range = (m: number) => (m >= 1000 ? km(m) : `${Math.round(m)} m`)

// Use the same whole metres available for stopping as the reserve calculation.
export const hazardDistance = (m: number) =>
  m > 0 && m < 1 ? '<1 m' : `${Math.floor(m).toLocaleString('en-IN')} m`

type Resource = { name: string; site: Point; available: boolean; level: number }
// Fictional resources for a single incident exercise.
export const units: Resource[] = [
  { name: 'Unit 14', site: [4600, 5170], available: true, level: 1 },
  { name: 'Unit 22', site: [9920, 8360], available: true, level: 1 },
  { name: 'Unit 09', site: [6750, 7210], available: false, level: 1 },
]
export const centres: Resource[] = [
  { name: 'North Trauma', site: [9040, 3530], available: true, level: 2 },
  { name: 'City Trauma', site: [7430, 10210], available: true, level: 2 },
  { name: 'West Clinic', site: [3100, 8370], available: true, level: 1 },
  { name: 'Central Trauma', site: [6110, 7000], available: false, level: 2 },
]
export function match(m: number, items: Resource[], level = 1) {
  const { point } = position(m)
  return items
    .filter((r) => r.available && r.level >= level)
    .map((r) => ({ ...r, eta: (distance(point, r.site) * 1.4) / 500 }))
    .sort((a, b) => a.eta - b.eta)[0]
}

// OpenStreetMap points of interest from the same extract as the road geometry.
export const hospitals: { name: string; site: Point }[] = [
  { name: 'Apollo Hospitals', site: [9394, 3654] },
  { name: 'Baramunda Hospital', site: [4005, 10307] },
  { name: 'Capital Hospital (Bhubaneswar)', site: [7731, 12699] },
  { name: 'ESI Hospital', site: [7408, 4696] },
  { name: 'Kalinga Hospital', site: [6963, 2132] },
  { name: 'Sparsh Hospital & Critical Care Pvt. Ltd.', site: [11570, 5690] },
  { name: 'Trinity Neuro Hospital and Trauma Centre', site: [10904, 5761] },
  { name: 'Unit-4 Govt. Hospital', site: [8564, 8766] },
  { name: 'Usthi Hospital And Research Centre', site: [5599, 6062] },
  { name: 'Vivekananda Hospital', site: [3537, 8890] },
]
export function osmLink(site: Point) {
  const [lat, lon] = coordinates(site).split(', ')
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}`
}
export function project(lat: number, lon: number) {
  const point: Point = [
    ((lon + 180) / 360) * world - 12096 * 4096,
    ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * world - 7247 * 4096,
  ]
  let m = 0,
    offset = Infinity
  for (let i = 1; i < road.length; i++) {
    const [x, y] = road[i - 1],
      dx = road[i][0] - x,
      dy = road[i][1] - y
    const fraction = Math.max(
      0,
      Math.min(1, ((point[0] - x) * dx + (point[1] - y) * dy) / (dx * dx + dy * dy)),
    )
    const gap = distance(point, [x + fraction * dx, y + fraction * dy])
    if (gap < offset) {
      offset = gap
      m = marks[i - 1] + fraction * (marks[i] - marks[i - 1])
    }
  }
  return { point, offset, m: Math.min(m, lengthM) }
}

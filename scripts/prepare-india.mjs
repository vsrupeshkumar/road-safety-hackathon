// Use a local GPX snapshot. Avoid repeated calls to the live OSM trackpoints API.
// Only relative time and along-corridor distance are retained. Never join pages,
// segment breaks or excursions outside the mapped pilot.
import { readFileSync } from 'node:fs'
import { project } from '../src/route.ts'
const tracks = []
const seen = new Set()
let timed = 0,
  inside = 0,
  duplicates = 0
for (const file of process.argv.slice(2)) {
  // Optional separator excludes points seen in the preceding snapshot.
  if (file === '--exclude-prior') {
    tracks.length = 0
    timed = inside = duplicates = 0
    continue
  }
  for (const seg of readFileSync(file, 'utf8').split('<trkseg>').slice(1)) {
    let run, origin, prev
    for (const [, lat, lon, stamp] of seg.matchAll(
      /<trkpt lat="([^"]+)" lon="([^"]+)">\s+<time>(.*?)<\/time>/g,
    )) {
      const t = Date.parse(stamp)
      if (!Number.isFinite(t)) continue
      timed++
      const { m, offset } = project(Number(lat), Number(lon))
      if (offset > 80) {
        run = null
        continue
      }
      inside++
      const key = [t, lat, lon].join('/')
      if (seen.has(key)) {
        duplicates++
        run = null
        continue
      }
      seen.add(key)
      if (!run || t <= prev || t - prev > 10000) {
        run = []
        tracks.push(run)
        origin = t
      }
      run.push([t - origin, Math.round(m * 10) / 10])
      prev = t
    }
  }
}
if (!tracks.length) throw Error('Expected timestamped OSM GPX 1.0 page files')
console.log(
  JSON.stringify({
    source: '© OpenStreetMap contributors, ODbL 1.0',
    timed,
    inside,
    duplicates,
    tracks,
  }),
)

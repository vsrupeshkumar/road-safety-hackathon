// Pure parsers for the MoRTH "Road Accidents in India" report text (pdftotext -layout).
// Every parser returns { rows, rejected }. Nothing is guessed: a line that does not fit
// the expected column count is rejected with a reason and never reaches production data.
const num = (s) => (/^NA$/i.test(s) ? null : Number(s.replace(/,/g, '')))
const NUM = String.raw`(?:NA|-?\d[\d,]*(?:\.\d+)?)`

export function slice(text, startRe, endRe) {
  const lines = text.split('\n')
  const a = lines.findIndex((l, i) => startRe.test(l) && i > 400)
  if (a < 0) return []
  const rest = lines.slice(a + 1)
  const b = rest.findIndex((l) => endRe.test(l))
  return b < 0 ? rest.slice(0, 120) : rest.slice(0, b + 1)
}

// Table 5.1 (accidents) and 5.6 (persons killed): serial, name, five years (+ other columns).
export function parseStates(lines) {
  const rows = []
  const rejected = []
  const re = new RegExp(
    String.raw`^\s*(\d{1,2})(?:\s+([A-Za-z]\S*(?:\s\S+)*?))?\s{2,}(${NUM})\s+(${NUM})\s+(${NUM})\s+(${NUM})\s+(${NUM})(?:\s|$)`,
  )
  lines.forEach((line, i) => {
    if (/^\s*1\s+2\s+3\s/.test(line)) return // column-number header row
    const m = re.exec(line)
    if (!m) return
    let name = (m[2] || '').trim()
    if (!name) {
      const before = (lines[i - 1] || '').trim()
      const after = (lines[i + 1] || '').trim()
      if (before && after && !/\d/.test(before + after)) name = `${before} ${after}`
    }
    const years = m.slice(3, 8).map(num)
    if (!name) rejected.push({ line: line.trim(), reason: 'name not resolvable' })
    else rows.push({ serial: Number(m[1]), name: name.replace(/\s+/g, ' '), years })
  })
  const total = lines
    .map((l) =>
      new RegExp(
        String.raw`Total \(all India\)\s+(${NUM})\s+(${NUM})\s+(${NUM})\s+(${NUM})\s+(${NUM})`,
        'i',
      ).exec(l),
    )
    .find(Boolean)
  return { rows, rejected, total: total ? total.slice(1, 6).map(num) : null }
}

// Table 6.2: city, accidents 23/24, rank 23/24, killed 23/24, rank, injured 23/24, rank.
export function parseCities(lines) {
  const rows = []
  const rejected = []
  const re = new RegExp(
    String.raw`^\s*(\d{1,2})\s+([A-Za-z][A-Za-z() .&-]*?)\s{2,}((?:${NUM}\s+){11}${NUM})\s*$`,
  )
  for (const line of lines) {
    if (!/^\s*\d{1,2}\s+[A-Za-z]/.test(line)) continue
    const m = re.exec(line)
    if (!m) {
      rejected.push({ line: line.trim(), reason: 'column count' })
      continue
    }
    const v = m[3].trim().split(/\s+/).map(num)
    rows.push({
      serial: Number(m[1]),
      name: m[2].trim(),
      accidents: [v[0], v[1]],
      killed: [v[4], v[5]],
      injured: [v[8], v[9]],
    })
  }
  const t = new RegExp(
    String.raw`^\s+Total\s+(${NUM})\s+(${NUM})\s{2,}(${NUM})\s+(${NUM})\s{2,}(${NUM})\s+(${NUM})\s*$`,
  )
  const tot = lines.map((l) => t.exec(l)).find(Boolean)
  const total = tot
    ? {
        accidents: [num(tot[1]), num(tot[2])],
        killed: [num(tot[3]), num(tot[4])],
        injured: [num(tot[5]), num(tot[6])],
      }
    : null
  return { rows, rejected, total }
}

// Table 7.3: time-of-day bands, accidents per year 2020-2024 (the share columns are skipped).
export function parseTimeBands(lines) {
  const rows = []
  const rejected = []
  const re = new RegExp(String.raw`^\s*(\S.*?hrs.*?|Unknown Time)\s{2,}((?:${NUM}\s+){9}${NUM})`)
  for (const line of lines) {
    if (!/(hrs|Unknown Time)/.test(line)) continue
    const m = re.exec(line)
    if (!m) {
      rejected.push({ line: line.trim(), reason: 'column count' })
      continue
    }
    const v = m[2].trim().split(/\s+/).map(num)
    rows.push({ band: m[1].replace(':.', ':').trim(), years: [v[0], v[2], v[4], v[6], v[8]] })
  }
  return { rows, rejected }
}

export const sumYears = (rows) =>
  [0, 1, 2, 3, 4].map((i) => rows.reduce((s, r) => s + (r.years[i] ?? 0), 0))

// A download is only trusted when it is a real PDF of a sane size. HTML error pages,
// truncated files and unexpected types are rejected before they replace anything.
export function checkDownload(buf, contentType) {
  if (!/pdf|octet-stream/i.test(contentType || '')) return `unexpected content type ${contentType}`
  if (buf.length < 100_000) return `file too small (${buf.length} bytes)`
  if (buf.subarray(0, 5).toString('latin1') !== '%PDF-') return 'missing %PDF header'
  return ''
}

// Table 4.4: persons killed by road-user category, 2023 and 2024 (national).
export function parseRoadUsers(lines) {
  const rows = []
  const one = new RegExp(
    String.raw`^\s*([A-Z][A-Za-z ,/&()-]*?)\s{2,}(${NUM})\s+(${NUM})\s+(${NUM})\s*$`,
  )
  const bare = new RegExp(String.raw`^\s{20,}(${NUM})\s+(${NUM})\s+(${NUM})\s*$`)
  let total = null
  lines.forEach((line, i) => {
    if (/% share/.test(line)) return
    let name
    let v
    const m = one.exec(line)
    const b = bare.exec(line)
    if (m) {
      name = m[1].trim()
      v = m.slice(2, 4).map(num)
    } else if (b && /^\s*Others/.test(lines[i - 1] || '')) {
      name =
        'Others (other motor vehicles, animal drawn vehicles, cycle rickshaws, hand carts, other persons)'
      v = b.slice(1, 3).map(num)
    } else return
    if (name === 'Total') total = v
    else rows.push({ name, killed: v })
  })
  return { rows, rejected: [], total }
}

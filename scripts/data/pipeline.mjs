// Reproducible ingestion of official road-safety statistics.
//   node scripts/data/pipeline.mjs discover|download|validate|build|verify|report|all
// Raw files stay in data/raw (git-ignored). Processed snapshots are replaced atomically and
// only after verification, so a failed run never damages the last good snapshot.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import {
  checkDownload,
  parseCities,
  parseRoadUsers,
  parseStates,
  parseTimeBands,
  slice,
  sumYears,
} from './parse.mjs'

const REPORT = {
  id: 'morth-raii-2024',
  title: 'Road Accidents in India 2024',
  publisher: 'Ministry of Road Transport and Highways (MoRTH), Transport Research Wing',
  url: 'https://morth.gov.in/backend/documents/uploaded/1781177676_V1gUW8tJWT.pdf',
  file: 'data/raw/morth-raii-2024.pdf',
  text: 'data/raw/morth-raii-2024.txt',
}
const OUT = 'data/processed/official.json'
const SNAP = 'src/data/official.json'
const years = [2020, 2021, 2022, 2023, 2024]
const read = (p, d) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : d)
const sha = (b) => createHash('sha256').update(b).digest('hex')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const atomic = (path, data) => {
  writeFileSync(`${path}.tmp`, data)
  renameSync(`${path}.tmp`, path)
}
const dirs = () => {
  for (const d of [
    'data/raw',
    'data/registry',
    'data/processed',
    'data/reports',
    'data/rejected',
    'src/data',
  ])
    mkdirSync(d, { recursive: true })
}

async function get(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(60_000),
        headers: { 'user-agent': 'RoadRelay-data-pipeline (research; contact via repository)' },
      })
      if (res.status === 429 || res.status >= 500) throw Error(`HTTP ${res.status}`)
      return {
        status: res.status,
        type: res.headers.get('content-type') || '',
        buf: Buffer.from(await res.arrayBuffer()),
      }
    } catch (e) {
      if (i === tries - 1) return { status: 0, type: '', buf: Buffer.alloc(0), error: String(e) }
      await sleep(1000 * 2 ** i)
    }
  }
}

// Lists data.gov.in resources about road accidents (metadata only) and probes whether the
// published CSV can be fetched by an automated client. A refusal is recorded, never bypassed.
async function discover() {
  const api =
    'https://www.data.gov.in/backend/dmspublic/v1/resources?filters%5Btitle%5D=accident&offset=0&limit=100'
  const res = await get(api)
  const rows = JSON.parse(res.buf.toString('utf8')).data.rows
  const pick = (v) => (Array.isArray(v) ? v[0] : v)
  const found = []
  for (const r of rows) {
    const title = pick(r.title)
    if (!/road accident|black spot|helmet|iRAD|eDAR/i.test(title)) continue
    const file = pick(r.datafile)
    await sleep(700)
    const probe = file ? await get(file, 1) : { status: 0, type: '' }
    found.push({
      title,
      publisher: []
        .concat(r.state_department || r.cdos_state_ministry || [])
        .slice(0, 3)
        .join(' / '),
      page: `https://www.data.gov.in${pick(r.node_alias) || ''}`,
      file,
      published: pick(r.published_date)
        ? new Date(pick(r.published_date) * 1000).toISOString().slice(0, 10)
        : null,
      licence: 'Government Open Data Licence - India (stated in the portal footer)',
      probe: { status: probe.status, type: probe.type },
      integrated: false,
      why:
        probe.status === 200
          ? 'downloadable but not parsed yet'
          : `file host answered HTTP ${probe.status}; not bypassed`,
    })
  }
  const reg = read('data/registry/sources.json', {})
  reg.discovered = { at: new Date().toISOString(), api, count: found.length, resources: found }
  atomic('data/registry/sources.json', JSON.stringify(reg, null, 2))
  console.log(
    `discovered ${found.length} data.gov.in resources, ${found.filter((f) => f.probe.status === 200).length} downloadable`,
  )
}

async function download() {
  if (existsSync(REPORT.file)) return console.log('cached', REPORT.file)
  const res = await get(REPORT.url)
  const bad =
    res.error || (res.status !== 200 ? `HTTP ${res.status}` : checkDownload(res.buf, res.type))
  if (bad) throw Error(`download rejected: ${bad}`)
  atomic(REPORT.file, res.buf)
  const sums = read('data/registry/checksums.json', {})
  sums[REPORT.id] = {
    sha256: sha(res.buf),
    bytes: res.buf.length,
    retrieved: new Date().toISOString(),
  }
  atomic('data/registry/checksums.json', JSON.stringify(sums, null, 2))
  console.log('downloaded', res.buf.length, 'bytes')
}

function extract() {
  if (!existsSync(REPORT.text)) execFileSync('pdftotext', ['-layout', REPORT.file, REPORT.text])
  return readFileSync(REPORT.text, 'utf8')
}

function transform() {
  const text = extract()
  const acc = parseStates(slice(text, /Table 5\.1:/, /Total \(all India\)/i))
  const killed = parseStates(slice(text, /Table 5\.6:/, /Total \(all India\)/i))
  const cities = parseCities(slice(text, /Table 6\.2:/, /^\s+Total\s+[\d,]+\s+[\d,]+\s{2,}/))
  const time = parseTimeBands(slice(text, /Table 7\.3:/, /Total 24 hrs/))
  const users = parseRoadUsers(
    slice(text, /Table 4\.4:/, /^\s*Total\s+[\d,]+\s+[\d,]+\s+[\d.]+\s*$/),
  )
  const bands = time.rows.filter((r) => !/^Total/.test(r.band))
  const timeTotal = time.rows.find((r) => /^Total/.test(r.band))
  const states = acc.rows.map((a) => {
    const k = killed.rows.find((r) => r.serial === a.serial)
    return { name: a.name, accidents: a.years, killed: k && k.name === a.name ? k.years : null }
  })
  const checks = [
    [
      'State accidents sum to the published All-India total, per year',
      years.map((_, i) => states.reduce((s, r) => s + (r.accidents[i] ?? 0), 0)),
      acc.total,
    ],
    [
      'State deaths sum to the published All-India total, per year',
      years.map((_, i) => states.reduce((s, r) => s + (r.killed?.[i] ?? 0), 0)),
      killed.total,
    ],
    [
      'Time-of-day bands sum to the published 24-hour total, per year',
      sumYears(bands),
      timeTotal?.years,
    ],
    [
      'City accidents 2023-24 sum to the published total',
      [0, 1].map((i) => cities.rows.reduce((s, r) => s + r.accidents[i], 0)),
      cities.total?.accidents,
    ],
    [
      'City deaths 2023-24 sum to the published total',
      [0, 1].map((i) => cities.rows.reduce((s, r) => s + r.killed[i], 0)),
      cities.total?.killed,
    ],
    [
      'City injured 2023-24 sum to the published total',
      [0, 1].map((i) => cities.rows.reduce((s, r) => s + r.injured[i], 0)),
      cities.total?.injured,
    ],
    [
      'Road-user deaths 2023-24 sum to the published total',
      [0, 1].map((i) => users.rows.reduce((s, r) => s + r.killed[i], 0)),
      users.total,
    ],
    [
      'Road-user deaths 2024 equal the state deaths total for 2024',
      [users.total?.[1]],
      [killed.total?.[4]],
    ],
  ].map(([name, got, want]) => ({
    name,
    got,
    want,
    ok: Boolean(want) && JSON.stringify(got) === JSON.stringify(want),
  }))
  const rejected = [
    ...users.rejected,
    ...acc.rejected,
    ...killed.rejected,
    ...cities.rejected,
    ...time.rejected,
  ]
  const sums = read('data/registry/checksums.json', {})[REPORT.id] || {}
  const data = {
    version: 1,
    kind: 'OFFICIAL HISTORICAL DATA',
    source: {
      id: REPORT.id,
      title: REPORT.title,
      publisher: REPORT.publisher,
      url: REPORT.url,
      sha256: sums.sha256 || null,
      retrieved: sums.retrieved || null,
      observation: '2020-2024',
    },
    years,
    national: {
      accidents: acc.total,
      killed: killed.total,
      timeBands: bands,
      timeTotal: timeTotal?.years,
    },
    roadUsers: { years: [2023, 2024], rows: users.rows, total: users.total },
    states,
    cities: { years: [2023, 2024], rows: cities.rows, total: cities.total },
    checks,
    quality: {
      accepted: { states: states.length, cities: cities.rows.length, timeBands: bands.length },
      rejected: rejected.length,
      locationPrecision: {
        'State-level aggregate': states.length,
        'City-level aggregate': cities.rows.length,
        'Official coordinates': 0,
      },
    },
  }
  return { data, rejected }
}

function build() {
  dirs()
  const { data, rejected } = transform()
  const failed = data.checks.filter((c) => !c.ok)
  if (failed.length || rejected.length) {
    atomic('data/rejected/rejected.json', JSON.stringify({ rejected, failed }, null, 2))
    throw Error(
      `verification failed (${failed.length} reconciliation, ${rejected.length} rejected rows); kept the last snapshot`,
    )
  }
  const json = `${JSON.stringify(data, null, 2)}\n`
  const reg = read('data/registry/sources.json', {})
  reg.primary = [
    {
      id: REPORT.id,
      title: REPORT.title,
      publisher: REPORT.publisher,
      sourceType: 'primary (government publication)',
      url: REPORT.url,
      format: 'PDF, 266 pages',
      observation: '2020-2024',
      geography: 'India: 36 states and UTs, 50 million-plus cities',
      coordinates: false,
      licence:
        'Not stated on the document. Treated as unresolved: the raw PDF is not redistributed; only the extracted statistics with citation are shipped.',
      tables: [
        '5.1 accidents by state',
        '5.6 deaths by state',
        '6.2 million-plus cities',
        '7.3 time of day',
      ],
      accepted: data.quality.accepted,
      rejected: rejected.length,
      sha256: data.source.sha256,
      retrieved: data.source.retrieved,
      limits: 'Aggregates only. No coordinates, no individual crash or black-spot locations.',
    },
    {
      id: 'dataful-black-spots',
      title: 'Black Spot MIS list (8,862 rows) republished by dataful.in',
      publisher: 'dataful.in (secondary); original: MoRTH Black Spot MIS',
      sourceType: 'secondary aggregator',
      url: 'https://dataful.in/datasets/21559/',
      licence: 'Custom licence (dataful.in terms); download needs an account',
      integrated: false,
      why: 'Not downloaded or redistributed: gated download and a restrictive licence. Rows give chainage text, not coordinates.',
    },
  ]
  atomic('data/registry/sources.json', JSON.stringify(reg, null, 2))
  atomic(OUT, json)
  atomic('src/data/sources.json', JSON.stringify(read('data/registry/sources.json', {}), null, 2))
  atomic(SNAP, json)
  atomic('data/rejected/rejected.json', JSON.stringify({ rejected: [], failed: [] }, null, 2))
  console.log('built', data.quality.accepted, 'rejected', rejected.length)
}

function report() {
  const d = read(OUT)
  const lines = [
    `# Data quality report`,
    '',
    `Source: ${d.source.title}, ${d.source.publisher}`,
    `Retrieved: ${d.source.retrieved}  SHA-256: ${d.source.sha256}`,
    '',
    '| Check | Result |',
    '|---|---|',
    ...d.checks.map((c) => `| ${c.name} | ${c.ok ? 'pass' : 'FAIL'} |`),
    '',
    `Accepted: ${JSON.stringify(d.quality.accepted)}  Rejected: ${d.quality.rejected}`,
    `Location precision: ${JSON.stringify(d.quality.locationPrecision)}`,
  ]
  atomic('data/reports/quality.md', `${lines.join('\n')}\n`)
  console.log(lines.join('\n'))
}

const verify = () => {
  const d = read(OUT)
  const sums = read('data/registry/checksums.json')[REPORT.id]
  if (!d || d.checks.some((c) => !c.ok))
    throw Error('processed snapshot missing or failing reconciliation')
  if (existsSync(REPORT.file) && sha(readFileSync(REPORT.file)) !== sums?.sha256)
    throw Error('raw file checksum mismatch')
  console.log('verified')
}

const cmd = process.argv[2]
const steps = {
  discover,
  download,
  validate: () => transform(),
  transform: build,
  build,
  verify,
  report,
}
dirs()
try {
  if (cmd === 'all') for (const s of ['download', 'build', 'verify', 'report']) await steps[s]()
  else
    await (
      steps[cmd] ||
      (() => {
        throw Error(`unknown command ${cmd}`)
      })
    )()
} catch (e) {
  console.error(String(e.message || e))
  process.exitCode = 1
}

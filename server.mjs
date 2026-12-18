import { createRelay, createWeather } from './scripts/relay.mjs'
import http, { createServer } from 'node:http'
import { readFileSync, mkdirSync, statSync, createReadStream } from 'node:fs'
import { join, resolve, extname, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.webp': 'image/webp',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
  '.mp4': 'video/mp4',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
}
function valid(p, total) {
  return (
    p &&
    Object.keys(p).sort().join(',') === 'at,g,id,lean,m' &&
    typeof p.id === 'string' &&
    /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(p.id) &&
    Number.isSafeInteger(p.at) &&
    p.at > 0 &&
    p.at <= Date.now() + 60000 &&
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

export function app(path, total, dir = resolve('dist')) {
  const db = new DatabaseSync(path)
  db.exec(
    'CREATE TABLE IF NOT EXISTS drills (id TEXT PRIMARY KEY, m INTEGER, at INTEGER, g REAL, lean REAL)',
  )
  const relay = createRelay(db, total)
  const weather = createWeather(fetch, db)
  const cleanup = setInterval(() => relay.expire(), 60000).unref()
  const insert = db.prepare('INSERT OR IGNORE INTO drills VALUES (?,?,?,?,?)')
  const get = db.prepare('SELECT * FROM drills WHERE id=?')
  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Cache-Control', 'no-cache')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; connect-src 'self' https://api.open-meteo.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'",
    )
    function json(status, value) {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(value))
    }
    try {
      const uri = new URL(req.url, 'http://localhost').pathname
      if (uri === '/api/weather' && req.method === 'GET') {
        try {
          return json(200, await weather())
        } catch {
          return json(503, { error: 'Weather unavailable' })
        }
      }
      if ((uri === '/api/drills' || uri === '/api/relay') && req.method === 'POST') {
        if (
          req.headers['content-type'] !== 'application/json' ||
          req.headers['sec-fetch-site'] === 'cross-site'
        )
          return json(415, { error: 'JSON required' })
        let body = ''
        req.setEncoding('utf8')
        for await (const chunk of req) {
          body += chunk
          if (body.length > 1024) return json(413, { error: 'Too large' })
        }
        let p
        try {
          p = JSON.parse(body)
        } catch {
          return json(400, { error: 'Bad JSON' })
        }
        if (uri === '/api/relay') return relay.handle(p, json)
        if (!valid(p, total)) return json(422, { error: 'Invalid drill' })
        const args = [p.id, p.m, p.at, p.g, p.lean]
        const { changes } = insert.run(...args)
        const row = get.get(p.id)
        if (Object.keys(row).some((k) => p[k] !== row[k]))
          return json(409, { error: 'Conflicting drill' })
        return json(changes ? 201 : 200, { id: p.id, received: true })
      }
      if (!['GET', 'HEAD'].includes(req.method)) return json(405, { error: 'Method not allowed' })
      const file = resolve(dir, `.${uri === '/' ? '/index.html' : uri}`)
      if (!file.startsWith(dir + sep) || !statSync(file, { throwIfNoEntry: false })?.isFile())
        return json(404, { error: 'Missing' })
      res.writeHead(200, {
        'Content-Type': types[extname(file)] || 'application/octet-stream',
        'Content-Length': statSync(file).size,
      })
      if (req.method === 'HEAD') return res.end()
      createReadStream(file)
        .on('error', () => res.destroy())
        .pipe(res)
    } catch {
      if (!res.headersSent) json(500, { error: 'Unavailable' })
    }
  })
  server.on('close', () => {
    clearInterval(cleanup)
    db.close()
  })
  return server
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  http.setGlobalProxyFromEnv?.()
  const root = process.env.DATA_DIR || '.data'
  mkdirSync(root, { recursive: true })
  const limit = Number(readFileSync('dist/route-length.txt', 'utf8'))
  app(join(root, 'drills.db'), limit).listen(
    Number(process.env.PORT || 3000),
    process.env.HOST || '127.0.0.1',
    () => console.log('RoadRelay listening on port', process.env.PORT || 3000),
  )
}

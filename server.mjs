import { validDrill as valid } from './src/drill.mjs'
import { createRelay, createWeather, isBusy } from './scripts/relay.mjs'
import { createAccounts } from './scripts/accounts.mjs'
import { createRooms } from './scripts/rooms.mjs'
import http, { createServer } from 'node:http'
import { readFileSync, mkdirSync, statSync, createReadStream } from 'node:fs'
import { join, resolve, extname, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pipeline } from 'node:stream/promises'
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
export function app(path, total, dir = 'dist', options = {}) {
  if (!Number.isSafeInteger(total) || total <= 0) throw Error('Invalid route length')
  const db = new DatabaseSync(path)
  try {
    return serve(db, total, resolve(dir), options)
  } catch (error) {
    db.close()
    throw error
  }
}

function serve(db, total, dir, options) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS drills (id TEXT PRIMARY KEY, m INTEGER, at INTEGER, g REAL, lean REAL)',
  )
  const relay = createRelay(db, total)
  const accounts = createAccounts(db, options.accounts)
  const rooms = createRooms(db)
  const weather = createWeather(fetch, db)
  const insert = db.prepare('INSERT OR IGNORE INTO drills VALUES (?,?,?,?,?)')
  const get = db.prepare('SELECT * FROM drills WHERE id=?')
  // Reads one small JSON body. Refuses anything that is not JSON from this site.
  async function readJson(req, limit) {
    if (
      !/^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?$/i.test(
        req.headers['content-type'] ?? '',
      ) ||
      req.headers['sec-fetch-site'] === 'cross-site'
    )
      throw Object.assign(new Error('JSON required'), { status: 415 })
    const chunks = []
    let bytes = 0
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      bytes += chunk.length
      if (bytes > limit) {
        req.resume()
        throw Object.assign(new Error('Too large'), { status: 413 })
      }
      chunks.push(chunk)
    }
    try {
      return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))
    } catch {
      throw Object.assign(new Error('Bad JSON'), { status: 400 })
    }
  }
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
      if (uri === '/api/health' && ['GET', 'HEAD'].includes(req.method)) {
        // Liveness plus a database read, so an operator's probe fails when storage does.
        db.prepare('SELECT 1').get()
        return json(200, { ok: true })
      }
      if (uri === '/api/weather' && req.method === 'GET') {
        try {
          return json(200, await weather())
        } catch {
          return json(503, { error: 'Weather unavailable' })
        }
      }
      if (
        uri.startsWith('/api/auth/') ||
        uri.startsWith('/api/account') ||
        uri.startsWith('/api/history')
      ) {
        if (await accounts.handle(req, res, uri, { json, body: (limit) => readJson(req, limit) }))
          return
      }
      if (uri === '/api/rooms' && req.method === 'POST')
        return rooms.handle(await readJson(req, 2048), json)
      if ((uri === '/api/drills' || uri === '/api/relay') && req.method === 'POST') {
        const p = await readJson(req, 1024)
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
      const stat = file.startsWith(dir + sep) ? statSync(file, { throwIfNoEntry: false }) : null
      if (!stat?.isFile()) return json(404, { error: 'Missing' })
      res.writeHead(200, {
        'Content-Type': types[extname(file)] || 'application/octet-stream',
        'Content-Length': stat.size,
      })
      if (req.method === 'HEAD') return res.end()
      await pipeline(createReadStream(file), res)
    } catch (error) {
      if (res.headersSent || res.destroyed) return
      if (error?.status === 503) {
        res.setHeader('Retry-After', '1')
        return json(503, { error: 'Busy. Try again in a moment.' })
      }
      if ([400, 413, 415].includes(error?.status))
        return json(error.status, { error: error.message })
      if (isBusy(error)) {
        res.setHeader('Retry-After', '1')
        return json(503, { error: 'Unavailable' })
      }
      json(500, { error: 'Unavailable' })
    }
  })
  const cleanup = setInterval(() => {
    try {
      relay.expire()
      rooms.expire()
      accounts.expire()
    } catch (error) {
      console.error('Report expiry failed', error.code)
    }
  }, 60000).unref()
  server.once('close', () => {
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
  const server = app(join(root, 'drills.db'), limit)
  server.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', () =>
    console.log('RoadRelay listening on port', server.address().port),
  )
  function shutdown() {
    if (!server.listening) return
    const deadline = setTimeout(() => server.closeAllConnections(), 8000).unref()
    server.close(() => clearTimeout(deadline))
  }
  process.once('SIGTERM', shutdown)
  process.once('SIGINT', shutdown)
}

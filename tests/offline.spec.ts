import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

// Exercise the actual build and worker against two consecutive releases, without
// modifying the app server or dist directory shared by the rest of the suite.
function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'roadrelay-sw-'))
  const root = join(dir, 'dist')
  mkdirSync(join(dir, 'scripts'))
  copyFileSync('scripts/worker.js', join(dir, 'scripts/worker.js'))
  mkdirSync(join(root, 'codex', 'downloads'), { recursive: true })
  const write = (file: string, body: string) => writeFileSync(join(root, file), body)
  const build = (version: string) => {
    write('index.html', `<p>${version}</p>`)
    write('corridor.json', JSON.stringify({ version }))
    execFileSync(process.execPath, ['--experimental-strip-types', resolve('scripts/offline.mjs')], {
      cwd: dir,
    })
    return readFileSync(join(root, 'sw.js'), 'utf8')
  }
  return { root, build, write, cleanup: () => rmSync(dir, { recursive: true, force: true }) }
}

test('deterministic offline build excludes generated output and review downloads', () => {
  const app = fixture()
  try {
    const first = app.build('A')
    app.write('codex/downloads/large.zip', 'download')
    mkdirSync(join(app.root, 'api'))
    app.write('api/private.json', '{}')
    const second = app.build('A')
    expect(first).toEqual(second)
    expect(second).not.toMatch(/route-length\.txt|large\.zip|private\.json/)
    expect(app.build('B')).not.toEqual(first)
  } finally {
    app.cleanup()
  }
})

async function probe(page: Page) {
  return page.evaluate(async () => {
    const worker = (await navigator.serviceWorker.ready).active
    if (!worker) throw Error('No active worker')
    return new Promise<boolean>((resolve, reject) => {
      const channel = new MessageChannel()
      const timeout = setTimeout(() => reject(Error('Readiness probe timed out')), 3000)
      channel.port1.onmessage = (e) => {
        clearTimeout(timeout)
        channel.port1.close()
        resolve(e.data.ready === true)
      }
      worker.postMessage({ type: 'roadrelay:check' }, [channel.port2])
    })
  })
}

async function update(page: Page) {
  return page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready
    const next = await registration.update()
    const worker = next.installing || next.waiting
    if (!worker) return 'redundant'
    return new Promise<ServiceWorkerState>((resolve) => {
      const changed = () => {
        if (worker.state !== 'installing') resolve(worker.state)
      }
      worker.addEventListener('statechange', changed)
      changed()
    })
  })
}

test('repairs an evicted map, rejects a mixed update and keeps open tabs and pending state intact', async ({
  page,
  context,
}) => {
  const app = fixture()
  // A real origin lets the browser fetch sw.js and its imports outside page routing.
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
    if (!['sw.js', 'index.html', 'corridor.json'].includes(file)) {
      res.writeHead(404).end()
      return
    }
    const type =
      file === 'sw.js'
        ? 'text/javascript'
        : file === 'index.html'
          ? 'text/html'
          : 'application/json'
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' })
    res.end(readFileSync(join(app.root, file)))
  })
  try {
    app.build('A')
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const address = server.address()
    if (!address || typeof address === 'string') throw Error('Local server unavailable')
    const origin = `http://127.0.0.1:${address.port}/`
    await page.goto(`${origin}#ride`)
    await page.evaluate(async () => {
      await caches.open('roadrelay-unrelated')
      localStorage.setItem('pending', 'unsent')
      await navigator.serviceWorker.register('/sw.js')
      await navigator.serviceWorker.ready
    })
    expect(await probe(page)).toBe(true)
    const initial = await page.evaluate(async () => {
      const key = (await caches.keys()).find((k) => /^roadrelay-[0-9a-f]{16}$/.test(k))
      if (!key) throw Error('Missing offline cache')
      await (await caches.open(key)).delete('/corridor.json')
      return key
    })
    app.write('corridor.json', 'incorrect map')
    expect(await probe(page)).toBe(false)
    expect(
      await page.evaluate(async () =>
        fetch('/corridor.json').then(
          () => 'served',
          () => 'rejected',
        ),
      ),
    ).toBe('rejected')
    app.write('corridor.json', JSON.stringify({ version: 'A' }))
    expect(await probe(page)).toBe(true)
    app.build('B')
    app.write('index.html', '<p>incomplete release</p>')
    expect(await update(page)).toBe('redundant')
    expect(await probe(page)).toBe(true)
    app.build('C')
    expect(await update(page)).toBe('installed')
    const other = await context.newPage()
    await context.setOffline(true)
    await other.goto(`${origin}?from=invite#live`)
    await expect(other.locator('p')).toHaveText('A')
    expect(await other.evaluate(async () => (await fetch('/corridor.json')).json())).toEqual({
      version: 'A',
    })
    await page.close()
    await other.close()
    const fresh = await context.newPage()
    await fresh.goto(`${origin}#ride`)
    await expect(fresh.locator('p')).toHaveText('C')
    expect(await fresh.evaluate(() => localStorage.getItem('pending'))).toBe('unsent')
    const keys = await fresh.evaluate(() => caches.keys())
    expect(keys).not.toContain(initial)
    expect(keys).toContain('roadrelay-unrelated')
  } finally {
    await context.setOffline(false)
    server.close()
    app.cleanup()
  }
})

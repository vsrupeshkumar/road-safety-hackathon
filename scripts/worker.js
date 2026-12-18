const key = 'roadrelay-__HASH__'
const manifest = ['__ASSETS__'] // replaced by scripts/offline.mjs
const scope = self.registration.scope
const assets = new Map(manifest.map(([path, digest]) => [new URL(path, scope).href, digest]))
const verified = (url) =>
  new Request(url, {
    cache: 'reload',
    mode: 'same-origin',
    redirect: 'error',
    integrity: assets.get(url),
  })

// addAll commits atomically. If the server changes builds during installation,
// a mismatched response rejects the new worker and leaves the active one intact.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(key).then(async (cache) => {
      try {
        await cache.addAll(Array.from(assets.keys(), verified))
      } catch (error) {
        // A rollback can reuse an existing cache that is still serving tabs.
        if (!(await cache.keys()).length) await caches.delete(key)
        throw error
      }
    }),
  )
})
// Let existing tabs finish before switching versions. Forcing activation can
// strand a running offline session on assets from an incompatible build.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.allSettled(
          keys
            .filter((name) => /^roadrelay-[0-9a-f]{16}$/.test(name) && name !== key)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

async function ensureShell() {
  const cache = await caches.open(key)
  const stored = new Set((await cache.keys()).map((req) => req.url))
  const missing = Array.from(assets.keys()).filter((url) => !stored.has(url))
  if (missing.length) await cache.addAll(missing.map(verified))
}

self.addEventListener('message', (event) => {
  const port = event.ports[0]
  if (event.data?.type !== 'roadrelay:check' || !port) return
  event.waitUntil(
    ensureShell().then(
      () => port.postMessage({ ready: true }),
      () => port.postMessage({ ready: false }),
    ),
  )
})

async function readAsset(url, request) {
  const cache = await caches.open(key).catch(() => null)
  const stored = await cache?.match(url).catch(() => null)
  if (stored) return stored
  try {
    const response = await fetch(verified(url))
    if (response.ok) await cache?.put(url, response.clone()).catch(() => {})
    return response
  } catch {
    // Navigation can recover online after eviction. An existing page must
    // never receive a mismatched map or script from a different release.
    return request.mode === 'navigate' ? fetch(request) : Response.error()
  }
}
self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  url.search = ''
  url.hash = '' // Group and Live ride fragments never identify a separate HTML asset.
  if (url.href === scope) url.pathname += 'index.html'
  // Only explicitly bundled assets. Never retain API responses or location data.
  if (assets.has(url.href)) event.respondWith(readAsset(url.href, request))
})

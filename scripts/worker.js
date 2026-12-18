const key = 'roadrelay-__HASH__'
const assets = ['__ASSETS__'] // injected after build
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(key).then((cache) => cache.addAll(assets)))
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((name) => name.startsWith('roadrelay-') && name !== key)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})
self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return
  const path = url.pathname === '/' ? './index.html' : `.${url.pathname}`
  if (!assets.includes(path)) return
  event.respondWith(
    caches.open(key).then(async (cache) => (await cache.match(path)) || fetch(request)),
  )
})

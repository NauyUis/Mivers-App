// Keeps the app's own files on the phone, so Mivers opens even with no signal.
// Captures themselves are kept by src/lib/queue.js, not here.

const CACHE = 'mivers-v1'

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      const page = await fetch('./', { cache: 'no-store' })
      const html = await page.clone().text()
      await cache.put('./', page)
      // Also keep the files the page loads (scripts, styles, icons).
      const files = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
        .map((match) => match[1])
        .filter((url) => !/^[a-z]+:/i.test(url))
      await Promise.allSettled(files.map((url) => cache.add(url)))
    })(),
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  // Only the app's own files. Calls to GitHub always go straight to the network.
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    // The page: try the network first so updates arrive, and fall back to the saved copy.
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone()
          caches.open(CACHE).then((cache) => cache.put('./', copy))
          return response
        })
        .catch(() => caches.match('./')),
    )
    return
  }

  // Scripts, styles, icons: the saved copy first, then the network (and save it).
  event.respondWith(
    caches.match(request).then(
      (saved) =>
        saved ||
        fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone()
            caches.open(CACHE).then((cache) => cache.put(request, copy))
          }
          return response
        }),
    ),
  )
})

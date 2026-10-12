/* Only public local images. No navigation fallback, request queue or forced update. */
const CACHE_NAME = 'btm-client-v1'
const MAX_ENTRIES = 48
const ICONS = new Set(['/pwa/icon-192.png', '/pwa/icon-512.png', '/pwa/maskable-512.png', '/pwa/apple-touch-icon.png'])
let writes = Promise.resolve()

function permitted(request) {
  const url = new URL(request.url)
  let path
  try { path = decodeURIComponent(url.pathname) } catch { return false }
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.search || request.mode === 'navigate') return false
  if (/token|reservation|_rsc/i.test(request.url) || /token|reservation|_rsc/i.test(path) || /^\/(api|reservation|gestion|agency|_next)(\/|$)/i.test(path)) return false
  if (request.headers.get('RSC') || request.headers.get('Next-Router-Prefetch') || /text\/html|text\/x-component/i.test(request.headers.get('Accept') || '') || request.headers.has('Authorization') || request.headers.has('Range')) return false
  return ICONS.has(path) || /^\/fleet\/[a-z0-9_/-]+\.(png|jpe?g|webp|avif|gif|svg)$/i.test(path)
}

function publicImage(response) {
  return response.ok && response.status === 200 && response.type === 'basic' && !response.redirected &&
    /^image\//i.test(response.headers.get('Content-Type') || '') &&
    !/no-store|private|no-cache/i.test(response.headers.get('Cache-Control') || '') &&
    !response.headers.has('Set-Cookie') && !/cookie|authorization|\*/i.test(response.headers.get('Vary') || '')
}

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(names => Promise.all(names.filter(name => name.startsWith('btm-client-') && name !== CACHE_NAME).map(name => caches.delete(name)))))
})

self.addEventListener('fetch', event => {
  if (!permitted(event.request)) return
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME)
    const cached = await cache.match(event.request)
    if (cached && publicImage(cached)) return cached
    if (cached) await cache.delete(event.request)
    const response = await fetch(event.request)
    if (publicImage(response)) {
      const copy = response.clone()
      writes = writes.catch(() => {}).then(async () => {
        await cache.put(event.request, copy)
        const keys = await cache.keys()
        for (const key of keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES))) await cache.delete(key)
      })
      event.waitUntil(writes.catch(() => {}))
    }
    return response
  })())
})

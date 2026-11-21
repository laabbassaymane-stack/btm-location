import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import type { MetadataRoute } from 'next'

const source = readFileSync('public/sw.js', 'utf8')
const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as MetadataRoute.Manifest
function worker() {
  const listeners: Record<string, (event: any) => void> = {}
  const entries = new Map<string, Response>()
  const names = new Set(['btm-client-v0', 'btm-client-v1', 'other-app'])
  let fetched = 0
  let networkError = false
  let response = new Response('image', { headers: { 'Content-Type': 'image/png' } })
  Object.defineProperty(response, 'type', { value: 'basic' })
  const cache = {
    match: async (r: Request) => entries.get(r.url),
    put: async (r: Request, value: Response) => { Object.defineProperty(value, 'type', { value: 'basic', configurable: true }); entries.set(r.url, value) },
    keys: async () => [...entries.keys()].map(url => new Request(url)),
    delete: async (r: Request) => entries.delete(r.url),
  }
  vm.runInNewContext(source, {
    URL, Promise, Set, self: { location: { origin: 'https://qa.test' }, addEventListener: (name: string, fn: any) => { listeners[name] = fn } },
    caches: { open: async (name: string) => { names.add(name); return cache }, keys: async () => [...names], delete: async (name: string) => names.delete(name) },
    fetch: async (_request: Request, init: RequestInit) => { assert.equal(init.cache, 'no-cache'); fetched++; if (networkError) throw new TypeError('offline'); const copy = response.clone(); Object.defineProperty(copy, 'type', { value: 'basic' }); return copy },
  })
  return { entries, names, offline(value: boolean) { networkError = value }, get fetched() { return fetched }, setResponse(value: Response) { response = value }, async request(path: string, init: RequestInit = {}) {
    let result: Promise<Response> | undefined
    const pending: Promise<unknown>[] = []
    listeners.fetch({ request: new Request(new URL(path, 'https://qa.test'), init), respondWith(p: Promise<Response>) { result = p }, waitUntil(p: Promise<unknown>) { pending.push(p) } })
    if (result) await result
    await Promise.all(pending)
    return result ? await result : null
  }, async activate() { let pending: Promise<unknown> | undefined; listeners.activate({ waitUntil(p: Promise<unknown>) { pending = p } }); await pending } }
}

test('manifest has public identity, unrestricted orientation and launcher icons', () => {
  const value = manifest
  assert.equal(value.id, '/'); assert.equal(value.start_url, '/'); assert.equal(value.scope, '/')
  assert.equal(value.name, 'BTM DRIVE'); assert.equal(value.short_name, 'BTM DRIVE'); assert.equal(value.display, 'standalone')
  assert.equal(value.orientation, undefined); assert.equal(value.shortcuts, undefined)
  for (const icon of value.icons!) {
    const png = readFileSync('public' + icon.src)
    const size = Number(icon.sizes!.split('x')[0])
    assert.equal(png.readUInt32BE(16), size); assert.equal(png.readUInt32BE(20), size)
  }
})
test('SW passes every sensitive, non-image and non-GET request to the browser', async () => {
  const w = worker()
  for (const path of ['/api/vehicles','/reservation','/reservation/contrat?token=secret','/reservation/recu?reservation=secret','/gestion','/agency','/_next/image?url=/fleet/a.png','/fleet/token.png','/fleet/reservation.png','/fleet/a.pdf','/fleet/a.png?_rsc=1','/fleet/a.png?x=1','https://other.test/fleet/a.png','/','/_next/static/a.js','/pwa/unknown.png']) assert.equal(await w.request(path), null, path)
  for (const init of [{ method: 'POST' },{ method: 'PUT' },{ headers: { RSC: '1' } },{ headers: { Accept: 'text/html' } },{ headers: { Authorization: 'secret' } },{ headers: { 'Next-Router-Prefetch': '1' } }]) assert.equal(await w.request('/fleet/a.png', init as RequestInit), null)
  assert.equal(w.fetched, 0); assert.equal(w.entries.size, 0)
  assert.doesNotMatch(source, /skipWaiting|clients\.claim|indexedDB|addEventListener\(['"]sync/)
})
test('only public successful image responses are cached; size and cleanup are bounded', async () => {
  const w = worker()
  await w.request('/pwa/icon-192.png'); assert.equal(w.entries.size, 1)
  const responseHeaders: Record<string, string>[] = [{ 'Content-Type': 'image/png', 'Cache-Control': 'private' },{ 'Content-Type': 'image/png', 'Cache-Control': 'no-store' },{ 'Content-Type': 'application/pdf' },{ 'Content-Type': 'text/html' },{ 'Content-Type': 'image/png', Vary: 'Cookie' }]
  for (const headers of responseHeaders) {
    const value = new Response('private', { headers }); Object.defineProperty(value, 'type', { value: 'basic' }); w.setResponse(value)
    await w.request('/fleet/private.png'); assert.equal(w.entries.has('https://qa.test/fleet/private.png'), false)
  }
  const value = new Response('public', { headers: { 'Content-Type': 'image/png' } }); Object.defineProperty(value, 'type', { value: 'basic' }); w.setResponse(value)
  await Promise.all(Array.from({ length: 60 }, (_, i) => w.request(`/fleet/car-${i}.png`)))
  assert.equal(w.entries.size, 48)
  assert.equal([...w.entries.keys()].some(key => /token|reservation/i.test(key)), false)
  await w.activate(); assert.equal(w.names.has('btm-client-v0'), false); assert.equal(w.names.has('btm-client-v1'), false); assert.equal(w.names.has('other-app'), true)
})

test('a replaced public image refreshes in the same worker and survives a network failure', async () => {
  const w = worker()
  function image(body: string, cacheControl = 'public') {
    const response = new Response(body, { headers: { 'Content-Type': 'image/png', 'Cache-Control': cacheControl } })
    Object.defineProperty(response, 'type', { value: 'basic' })
    return response
  }
  w.setResponse(image('first'))
  assert.equal(await (await w.request('/fleet/car.png'))!.text(), 'first')
  w.setResponse(image('replacement'))
  assert.equal(await (await w.request('/fleet/car.png'))!.text(), 'replacement')
  assert.equal(await w.entries.get('https://qa.test/fleet/car.png')!.clone().text(), 'replacement')
  w.offline(true)
  assert.equal(await (await w.request('/fleet/car.png'))!.clone().text(), 'replacement')
  w.offline(false)
  w.setResponse(image('private replacement', 'private, no-store'))
  assert.equal(await (await w.request('/fleet/car.png'))!.text(), 'private replacement')
  assert.equal(w.entries.has('https://qa.test/fleet/car.png'), false)
  w.offline(true)
  await assert.rejects(() => w.request('/fleet/car.png'), /offline/)
})

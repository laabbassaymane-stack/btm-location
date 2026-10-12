import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import manifest from '../app/manifest'

const source = readFileSync('public/sw.js', 'utf8')
function worker() {
  const listeners: Record<string, (event: any) => void> = {}
  const entries = new Map<string, Response>()
  const names = new Set(['btm-client-v0', 'other-app'])
  let fetched = 0
  let response = new Response('image', { headers: { 'Content-Type': 'image/png' } })
  Object.defineProperty(response, 'type', { value: 'basic' })
  const cache = {
    match: async (r: Request) => entries.get(r.url),
    put: async (r: Request, value: Response) => { entries.set(r.url, value) },
    keys: async () => [...entries.keys()].map(url => new Request(url)),
    delete: async (r: Request) => entries.delete(r.url),
  }
  vm.runInNewContext(source, {
    URL, Promise, Set, self: { location: { origin: 'https://qa.test' }, addEventListener: (name: string, fn: any) => { listeners[name] = fn } },
    caches: { open: async (name: string) => { names.add(name); return cache }, keys: async () => [...names], delete: async (name: string) => names.delete(name) },
    fetch: async () => { fetched++; return response },
  })
  return { entries, names, get fetched() { return fetched }, setResponse(value: Response) { response = value }, async request(path: string, init: RequestInit = {}) {
    let result: Promise<Response> | undefined
    const pending: Promise<unknown>[] = []
    listeners.fetch({ request: new Request(new URL(path, 'https://qa.test'), init), respondWith(p: Promise<Response>) { result = p }, waitUntil(p: Promise<unknown>) { pending.push(p) } })
    if (result) await result
    await Promise.all(pending)
    return !!result
  }, async activate() { let pending: Promise<unknown> | undefined; listeners.activate({ waitUntil(p: Promise<unknown>) { pending = p } }); await pending } }
}

test('manifest has public identity, unrestricted orientation and launcher icons', () => {
  const value = manifest()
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
  for (const path of ['/api/vehicles','/reservation','/reservation/contrat?token=secret','/reservation/recu?reservation=secret','/gestion','/agency','/_next/image?url=/fleet/a.png','/fleet/token.png','/fleet/reservation.png','/fleet/a.pdf','/fleet/a.png?_rsc=1','/fleet/a.png?x=1','https://other.test/fleet/a.png','/','/_next/static/a.js','/pwa/unknown.png']) assert.equal(await w.request(path), false, path)
  for (const init of [{ method: 'POST' },{ method: 'PUT' },{ headers: { RSC: '1' } },{ headers: { Accept: 'text/html' } },{ headers: { Authorization: 'secret' } },{ headers: { 'Next-Router-Prefetch': '1' } }]) assert.equal(await w.request('/fleet/a.png', init as RequestInit), false)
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
  await w.activate(); assert.equal(w.names.has('btm-client-v0'), false); assert.equal(w.names.has('other-app'), true)
})

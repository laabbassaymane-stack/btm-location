import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

test('signed contract reads require active staff and an RLS-visible reservation; drafts/tokens stay private', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'btm-signed-access-'))
  const globals = globalThis as typeof globalThis & { signedAccessFixture?: Record<string, unknown> }
  const reservation = '11111111-1111-4111-8111-111111111111'
  const signed = { reservationId: reservation, reference: 'BTM-TEST', clientSignature: { signedAt: '2026-10-11T10:00:00Z' }, secret: 'DO-NOT-EXPOSE' }
  try {
    const outfile = join(folder, 'routes.cjs')
    await build({
      stdin: { contents: `export * as signed from './app/api/gestion/contracts/signed/route'; export * as owner from './app/api/gestion/contracts/route'`, resolveDir: process.cwd(), loader: 'ts' },
      outfile, bundle: true, platform: 'node', format: 'cjs',
      plugins: [{ name: 'signed-access-fixtures', setup(builder) {
        builder.onResolve({ filter: /^server-only$/ }, () => ({ path: 'empty', namespace: 'fixture' }))
        builder.onResolve({ filter: /supabase\/(server|admin)$/ }, args => ({ path: args.path.endsWith('server') ? 'session' : 'admin', namespace: 'fixture' }))
        builder.onResolve({ filter: /(?:cms-store|contract-pdf|contract-store)$/ }, args => ({ path: args.path.split('/').at(-1)!, namespace: 'fixture' }))
        builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: {
          empty: '',
          session: 'export async function createClient(){return globalThis.signedAccessFixture.db}',
          admin: 'export function createAdminClient(){throw new Error("Owner-only operation was reached")}',
          'cms-store': 'export class CmsStoreError extends Error {}; export function contentRecord(){throw new Error("Unexpected content read")};export function saveContent(){throw new Error("Unexpected write")};export async function query(sql,params){const f=globalThis.signedAccessFixture;f.queries.push({sql,params});return f.rows}',
          'contract-pdf': 'export async function contractPdf(c){globalThis.signedAccessFixture.pdfCalls++;return new TextEncoder().encode("%PDF-fixture")}',
          'contract-store': 'export function archivedContract(){throw new Error("Owner only")};export function contractArchive(){throw new Error("Owner only")};export function contractPreparationState(){throw new Error("Owner only")};export function saveContractDetails(){throw new Error("Owner only")}',
        }[path] ?? '' }))
      } }],
    })
    const routes = createRequire(import.meta.url)(outfile)
    function fixture(options: { role?: string; active?: boolean; authenticated?: boolean; profileError?: boolean; visible?: boolean; bookingError?: boolean; rows?: unknown[] } = {}) {
      const f = { queries: [] as { sql: string; params: unknown[] }[], pdfCalls: 0, rows: options.rows ?? [{ data: JSON.stringify(signed) }], db: {
        auth: { getClaims: async () => ({ data: { claims: options.authenticated === false ? null : { sub: 'staff' } }, error: null }), signOut: async () => {}, getUser: async () => ({ data: { user: { email: 'staff@test.invalid' } } }) },
        from: (table: string) => ({ select: () => ({ eq: () => ({
          single: async () => ({ data: { role: options.role ?? 'receptionist', is_active: options.active ?? true }, error: options.profileError ? new Error('unavailable') : null }),
          maybeSingle: async () => ({ data: options.visible === false ? null : { id: reservation }, error: options.bookingError ? new Error('unavailable') : null }),
        }) }) }),
      } }
      globals.signedAccessFixture = f
      return f
    }
    const request = (suffix = '') => new Request(`https://btm.test/api/gestion/contracts/signed?reservation=${reservation}${suffix}`)
    for (const [options, status] of [
      [{ authenticated: false }, 401], [{ active: false }, 403], [{ role: 'cms' }, 403],
      [{ profileError: true }, 403], [{ visible: false }, 404], [{ bookingError: true }, 503],
    ] as const) {
      const f = fixture(options)
      const response = await routes.signed.GET(request('&pdf=1'))
      assert.equal(response.status, status)
      assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
      assert.equal(f.queries.length, 0)
      assert.equal(f.pdfCalls, 0)
    }
    fixture()
    assert.equal((await routes.signed.GET(new Request('https://btm.test/api/gestion/contracts/signed?reservation=invalid'))).status, 400)
    for (const role of ['owner', 'receptionist']) {
      const f = fixture({ role })
      const response = await routes.signed.GET(request())
      assert.equal(response.status, 200)
      assert.deepEqual(await response.json(), { signedContract: { signedAt: signed.clientSignature.signedAt } })
      assert.match(f.queries[0].sql, /signed_at IS NOT NULL/)
      assert.deepEqual(f.queries[0].params, [reservation])
      for (const suffix of ['&pdf=1', '&pdf=1&preview=1']) {
        const pdf = await routes.signed.GET(request(suffix))
        assert.equal(pdf.status, 200)
        assert.equal(pdf.headers.get('Content-Type'), 'application/pdf')
        assert.match(pdf.headers.get('Content-Disposition')!, suffix.includes('preview') ? /^inline;/ : /^attachment;/)
        assert.match(await pdf.text(), /^%PDF-/)
      }
    }
    const paper={...signed,clientSignature:null,paperSignature:{signedAt:'2026-10-13T17:00:00Z',recordedAt:'2026-10-13T17:00:00Z',recordedBy:'staff',recordedByName:'Reception',documentHash:'draft-hash',attachmentHash:'file-hash'}}
    fixture({role:'receptionist',rows:[{data:JSON.stringify(paper)}]})
    assert.deepEqual(await (await routes.signed.GET(request())).json(),{signedContract:{signedAt:paper.paperSignature.signedAt,method:'paper'}})
    assert.equal((await routes.signed.GET(request('&pdf=1'))).status,200)
    fixture({ rows: [] })
    assert.deepEqual(await (await routes.signed.GET(request())).json(), { signedContract: null })
    assert.equal((await routes.signed.GET(request('&pdf=1'))).status, 404)
    for (const invalid of [{ ...signed, clientSignature: null }, { ...signed, reservationId: 'different' }]) {
      const f = fixture({ rows: [{ data: JSON.stringify(invalid) }] })
      assert.equal((await routes.signed.GET(request('&pdf=1'))).status, 503)
      assert.equal(f.pdfCalls, 0)
    }
    fixture()
    assert.equal(routes.signed.POST, undefined)
    assert.equal(routes.signed.PUT, undefined)
    assert.equal((await routes.owner.GET(new Request(`https://btm.test/api/gestion/contracts?reservation=${reservation}`))).status, 403)
    assert.equal((await routes.owner.GET(new Request('https://btm.test/api/gestion/contracts?id=private-archive'))).status, 403)
    assert.equal((await routes.owner.PUT(new Request('https://btm.test/api/gestion/contracts', { method: 'PUT', headers: { Origin: 'https://btm.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ reservation, details: {} }) }))).status, 403)
  } finally {
    delete globals.signedAccessFixture
    await rm(folder, { recursive: true, force: true })
  }
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

test('owner guide requires an authenticated active owner and returns the private PDF', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'btm-owner-guide-'))
  const fixture = globalThis as typeof globalThis & { guideDb?: unknown }
  try {
    const output = join(folder, 'route.cjs')
    await build({ entryPoints: [resolve('app/api/gestion/guide/route.ts')], outfile: output, bundle: true, platform: 'node', format: 'cjs', plugins: [{
      name: 'isolated-guide-auth', setup(builder) {
        builder.onResolve({ filter: /^server-only$/ }, () => ({ path: 'empty', namespace: 'fixture' }))
        builder.onResolve({ filter: /supabase\/server$/ }, () => ({ path: 'supabase', namespace: 'fixture' }))
        builder.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: args.path === 'empty' ? '' : 'export async function createClient(){return globalThis.guideDb}' }))
      },
    }] })
    const { GET } = createRequire(import.meta.url)(output)
    function session(role: string, active = true, authenticated = true, profileError = false) {
      fixture.guideDb = {
        auth: { getClaims: async () => ({ data: { claims: authenticated ? { sub: 'fixture-owner' } : null }, error: null }) },
        from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { role, is_active: active }, error: profileError ? new Error('profile read failure') : null }) }) }) }),
      }
    }
    for (const [role, active, authenticated, profileError, status] of [
      ['owner', true, false, false, 401],
      ['receptionist', true, true, false, 403],
      ['cms', true, true, false, 403],
      ['owner', false, true, false, 403],
      ['owner', true, true, true, 403],
    ] as const) {
      session(role, active, authenticated, profileError)
      const response = await GET()
      assert.equal(response.status, status)
      assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
      assert.equal(response.headers.get('Content-Type')?.includes('application/pdf'), false)
    }
    session('owner')
    const response = await GET()
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Content-Type'), 'application/pdf')
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
    assert.equal(response.headers.get('Content-Disposition'), 'attachment; filename="Guide-proprietaire-BTM-DRIVE.pdf"')
    assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0, 5).toString(), '%PDF-')
  } finally {
    delete fixture.guideDb
    await rm(folder, { recursive: true, force: true })
  }
})

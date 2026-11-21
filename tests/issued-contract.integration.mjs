import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { build } from 'esbuild'
import { PDFDocument } from 'pdf-lib'

const require = createRequire(import.meta.url)
const UPNG = require('@pdf-lib/upng').default
mkdirSync('tmp', { recursive: true })
const directory = mkdtempSync(resolve('tmp/issued-contract-'))
process.env.CMS_DATA_DIR = directory
delete process.env.DATABASE_URL
delete process.env.VERCEL

const postgres = new PGlite()
globalThis.issuedContractTestQuery = (sql, parameters) => postgres.query(sql, parameters).then(result => result.rows)
const staff = { id: 'test-receptionist', name: 'Réception test' }

function rental(id = randomUUID()) {
  const form = new FormData()
  for (const [key, value] of Object.entries({
    requestId: id, customer: 'Locataire test', phone: '0600000000', vehicleName: 'Véhicule test',
    registration: 'TEST', pickupAt: '2030-05-10T10:00', returnAt: '2030-05-12T10:00',
    pickupLocation: 'Casablanca', returnLocation: 'Casablanca', dailyRate: '300.50', total: '601.00', insuranceExcess: '3000.00',
  })) form.set(key, value)
  return form
}

try {
  for (const database of ['sqlite', 'postgres']) {
    if (database === 'postgres') process.env.DATABASE_URL = 'postgres://fixture'
    const bundle = resolve(directory, `${database}.cjs`)
    await build({
      stdin: {
        contents: "export * from './lib/issued-contract-store'; export { query } from './lib/cms-store'",
        resolveDir: process.cwd(),
      },
      bundle: true, platform: 'node', format: 'cjs', packages: 'external', outfile: bundle,
      plugins: [{ name: 'fixtures', setup(builder) {
        builder.onResolve({ filter: /^(server-only|@neondatabase\/serverless)$/ }, ({ path }) => ({ path, namespace: 'fixture' }))
        builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({
          contents: path === 'server-only' ? '' : 'export const neon = () => ({ query: globalThis.issuedContractTestQuery })',
        }))
      } }],
    })
    const { issueContract, issuedContractArchive, issuedContractPdf, query } = require(bundle)
    const form = rental()
    const [saved, repeated] = await Promise.all([issueContract(staff, form), issueContract(staff, form)])
    assert.deepEqual(saved, repeated)
    assert.equal(saved.issuedBy, staff.name)
    assert.equal((await issuedContractArchive()).length, 1)
    const original = await issuedContractPdf(saved.id)
    assert.equal((await PDFDocument.load(original.bytes)).getPageCount(), 3)
    const [record] = await query('SELECT snapshot FROM issued_rental_contracts')
    const snapshot = JSON.parse(record.snapshot)
    assert.equal(snapshot.clientSignature, null)
    assert.equal(snapshot.displayAmounts.dailyRate, '300.50')
    assert.equal(snapshot.displayAmounts.total, '601.00')
    assert.equal(snapshot.details.insuranceExcess, '3000.00')
    form.set('total', '999')
    await assert.rejects(issueContract(staff, form), { status: 409 })
    await assert.rejects(query("UPDATE issued_rental_contracts SET customer = 'changed'"), /read-only/)
    await assert.rejects(query('DELETE FROM issued_rental_contracts'), /read-only/)
    if (database === 'postgres') await assert.rejects(query('TRUNCATE issued_rental_contracts'), /read-only/)
    assert.deepEqual(await issuedContractPdf(saved.id), original)

    const signed = rental()
    const pixels = new Uint8Array(400 * 100 * 4)
    for (let x = 20; x < 380; x++) pixels[(50 * 400 + x) * 4 + 3] = 255
    signed.set('signature', 'data:image/png;base64,' + Buffer.from(UPNG.encode([pixels.buffer], 400, 100, 0)).toString('base64'))
    await assert.rejects(issueContract(staff, signed), { status: 400 })
    signed.set('consent', 'on')
    const signedItem = await issueContract(staff, signed)
    const [signedRecord] = await query('SELECT snapshot FROM issued_rental_contracts WHERE id = $1', [signedItem.id])
    assert.ok(JSON.parse(signedRecord.snapshot).clientSignature.image)
    assert.equal((await issuedContractArchive()).length, 2)
    console.log(`PASS ${database}: issued PDF, idempotent save, database lock and optional signature`)
  }
} finally {
  await postgres.close()
}

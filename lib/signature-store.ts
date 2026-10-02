import 'server-only'
import { query, CmsStoreError } from './cms-store'
import { signatureDigest, type AgencySignature } from './agency-signature'

async function schema() {
  await query('CREATE TABLE IF NOT EXISTS agency_signature_versions (revision INTEGER PRIMARY KEY, data TEXT NOT NULL, actor TEXT NOT NULL, changed_at TEXT NOT NULL)')
  await query('CREATE TABLE IF NOT EXISTS receipt_signature_snapshots (document_key TEXT PRIMARY KEY, data TEXT NOT NULL, created_at TEXT NOT NULL)')
}

export async function signatureRecord() {
  await schema()
  const rows = await query('SELECT data FROM agency_signature_versions ORDER BY revision DESC LIMIT 1')
  return rows.length ? JSON.parse(String(rows[0].data)) as AgencySignature : null
}

export async function signatureHistory() {
  await schema()
  const rows = await query('SELECT data FROM agency_signature_versions ORDER BY revision DESC LIMIT 30')
  return rows.map(row => { const { image, ...metadata } = JSON.parse(String(row.data)) as AgencySignature; return { ...metadata, imageHash:image ? signatureDigest(image) : null } })
}

export async function saveSignature(input:Omit<AgencySignature,'updatedAt'|'actor'>, actor:string) {
  await schema()
  const current = await signatureRecord()
  if (input.revision !== (current?.revision ?? 0)) throw new CmsStoreError('La signature a été modifiée ailleurs. Rechargez la page.',409)
  const next:AgencySignature = { ...input, revision:input.revision+1, actor, updatedAt:new Date().toISOString() }
  // The primary key prevents concurrent owners from overwriting each other.
  try { await query('INSERT INTO agency_signature_versions (revision,data,actor,changed_at) VALUES ($1,$2,$3,$4)',[next.revision,JSON.stringify(next),actor,next.updatedAt]) }
  catch { throw new CmsStoreError('Enregistrement impossible. Rechargez la page puis réessayez.',409) }
  return next
}

export async function receiptSignature(documentKey:string) {
  await schema()
  let rows = await query('SELECT data FROM receipt_signature_snapshots WHERE document_key=$1',[documentKey])
  if (!rows.length) {
    const current = await signatureRecord()
    const snapshot = current?.enabled ? current : null
    await query('INSERT INTO receipt_signature_snapshots (document_key,data,created_at) VALUES ($1,$2,$3) ON CONFLICT (document_key) DO NOTHING',[documentKey,JSON.stringify(snapshot),new Date().toISOString()])
    rows = await query('SELECT data FROM receipt_signature_snapshots WHERE document_key=$1',[documentKey])
  }
  return JSON.parse(String(rows[0].data)) as AgencySignature|null
}

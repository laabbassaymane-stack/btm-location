import 'server-only'
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { neon } from '@neondatabase/serverless'
import { defaultSiteContent, type SiteContent } from './site-content'

type Row = Record<string, unknown>
type Owner = { email: string; name: string }
let localDb: DatabaseSync | undefined
let initialized: Promise<void> | undefined

export class CmsStoreError extends Error { constructor(message:string, public status=503) { super(message) } }

async function sqlite() {
  if (localDb) return localDb
  const { DatabaseSync } = await import('node:sqlite')
  const directory = process.env.CMS_DATA_DIR || path.join(process.cwd(), 'data')
  mkdirSync(directory, { recursive: true })
  localDb = new DatabaseSync(path.join(directory, 'btm-content.sqlite'))
  localDb.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;')
  return localDb
}

async function query(statement: string, parameters: (string | number | null)[] = []): Promise<Row[]> {
  if (process.env.DATABASE_URL) {
    const sql = neon(process.env.DATABASE_URL)
    return await sql.query(statement, parameters) as Row[]
  }
  if (process.env.VERCEL) throw new CmsStoreError('Connectez une base PostgreSQL à Vercel et renseignez DATABASE_URL.')
  const prepared = (await sqlite()).prepare(statement.replace(/\$\d+/g, '?'))
  return /^\s*SELECT\b/i.test(statement) || /\bRETURNING\b/i.test(statement) ? prepared.all(...parameters) as Row[] : (prepared.run(...parameters), [])
}

async function schema() {
  if (!initialized) initialized = (async () => {
    await query('CREATE TABLE IF NOT EXISTS cms_content (id INTEGER PRIMARY KEY, data TEXT NOT NULL, revision INTEGER NOT NULL, updated_at TEXT NOT NULL)')
    await query('CREATE TABLE IF NOT EXISTS cms_owner (email TEXT PRIMARY KEY, name TEXT NOT NULL, password_hash TEXT NOT NULL, salt TEXT NOT NULL)')
    await query('CREATE TABLE IF NOT EXISTS cms_sessions (token_hash TEXT PRIMARY KEY, email TEXT NOT NULL, expires_at BIGINT NOT NULL)')
    await query('CREATE TABLE IF NOT EXISTS cms_history (revision INTEGER PRIMARY KEY, data TEXT NOT NULL, actor TEXT NOT NULL, changed_at TEXT NOT NULL)')
  })().catch(error => { initialized = undefined; throw error })
  await initialized
}

export async function contentRecord(): Promise<{ content: SiteContent; revision: number }> {
  await schema()
  let rows = await query('SELECT data, revision FROM cms_content WHERE id = 1')
  if (rows.length === 0) {
    await query('INSERT INTO cms_content (id, data, revision, updated_at) VALUES (1, $1, 1, $2) ON CONFLICT (id) DO NOTHING', [JSON.stringify(defaultSiteContent), new Date().toISOString()])
    rows = await query('SELECT data, revision FROM cms_content WHERE id = 1')
  }
  const saved = JSON.parse(String(rows[0].data)) as SiteContent
  return { content: { ...defaultSiteContent, ...saved, agency: { ...defaultSiteContent.agency, ...saved.agency }, copy: { ...defaultSiteContent.copy, ...saved.copy } }, revision: Number(rows[0].revision) }
}

export async function publicContent(): Promise<SiteContent> {
  try { return (await contentRecord()).content }
  catch (error) {
    if (!process.env.DATABASE_URL && process.env.VERCEL && error instanceof CmsStoreError) return defaultSiteContent
    throw error
  }
}

export async function saveContent(content: SiteContent, expectedRevision: number, actor: string) {
  await schema()
  const next = expectedRevision + 1
  const data = JSON.stringify(content)
  const now = new Date().toISOString()
  const rows = await query('UPDATE cms_content SET data = $1, revision = $2, updated_at = $3 WHERE id = 1 AND revision = $4 RETURNING revision', [data, next, now, expectedRevision])
  if (rows.length === 0) throw new CmsStoreError('Cette page a été modifiée ailleurs. Rechargez-la avant de sauvegarder.', 409)
  await query('INSERT INTO cms_history (revision, data, actor, changed_at) VALUES ($1, $2, $3, $4)', [next, data, actor, now])
  return next
}

export async function contentHistory() {
  await schema()
  const rows = await query('SELECT revision, actor, changed_at FROM cms_history ORDER BY revision DESC LIMIT 20')
  return rows.map(row => ({ revision: Number(row.revision), actor: String(row.actor), changedAt: String(row.changed_at) }))
}

export async function restoreContent(revision: number, actor: string) {
  await schema()
  const rows = await query('SELECT data FROM cms_history WHERE revision = $1', [revision])
  if (!rows.length) throw new CmsStoreError('Version introuvable.', 404)
  const current = await contentRecord()
  return saveContent(JSON.parse(String(rows[0].data)) as SiteContent, current.revision, actor)
}

const hashPassword = (password: string, salt: string) => scryptSync(password, salt, 64).toString('hex')
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

async function bootstrapOwner() {
  await schema()
  const count = await query('SELECT email FROM cms_owner LIMIT 1')
  if (count.length) return
  const email = process.env.CMS_OWNER_EMAIL?.trim().toLowerCase()
  const password = process.env.CMS_OWNER_PASSWORD
  if (!email || !password || password.length < 12) throw new CmsStoreError('Configurez CMS_OWNER_EMAIL et CMS_OWNER_PASSWORD (12 caractères minimum).')
  const salt = randomBytes(16).toString('hex')
  await query('INSERT INTO cms_owner (email, name, password_hash, salt) VALUES ($1, $2, $3, $4) ON CONFLICT (email) DO NOTHING', [email, 'Propriétaire', hashPassword(password, salt), salt])
}

export async function ownerLogin(email: string, password: string): Promise<{ owner: Owner; token: string } | null> {
  await bootstrapOwner()
  const rows = await query('SELECT email, name, password_hash, salt FROM cms_owner WHERE email = $1', [email.trim().toLowerCase()])
  if (!rows.length) return null
  const row = rows[0]
  const actual = Buffer.from(hashPassword(password, String(row.salt)), 'hex')
  const expected = Buffer.from(String(row.password_hash), 'hex')
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null
  const token = `cms.${randomBytes(32).toString('hex')}`
  await query('INSERT INTO cms_sessions (token_hash, email, expires_at) VALUES ($1, $2, $3)', [hashToken(token), String(row.email), Date.now() + 8 * 60 * 60 * 1000])
  return { owner: { email: String(row.email), name: String(row.name) }, token }
}

export async function ownerFromToken(token: string): Promise<Owner | null> {
  if (!token.startsWith('cms.')) return null
  await schema()
  const rows = await query('SELECT o.email, o.name FROM cms_sessions s JOIN cms_owner o ON o.email = s.email WHERE s.token_hash = $1 AND s.expires_at > $2', [hashToken(token), Date.now()])
  return rows.length ? { email: String(rows[0].email), name: String(rows[0].name) } : null
}

export async function endOwnerSession(token: string) {
  if (token.startsWith('cms.')) await query('DELETE FROM cms_sessions WHERE token_hash = $1', [hashToken(token)])
}

export async function changeOwnerPassword(email: string, current: string, replacement: string) {
  if (replacement.length < 12) throw new CmsStoreError('Le nouveau mot de passe doit contenir au moins 12 caractères.', 400)
  const rows = await query('SELECT password_hash, salt FROM cms_owner WHERE email = $1', [email])
  if (!rows.length) throw new CmsStoreError('Compte propriétaire introuvable.', 404)
  const actual = Buffer.from(hashPassword(current, String(rows[0].salt)), 'hex')
  const expected = Buffer.from(String(rows[0].password_hash), 'hex')
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new CmsStoreError('Mot de passe actuel incorrect.', 400)
  const salt = randomBytes(16).toString('hex')
  await query('UPDATE cms_owner SET password_hash = $1, salt = $2 WHERE email = $3', [hashPassword(replacement, salt), salt, email])
  await query('DELETE FROM cms_sessions WHERE email = $1', [email])
}

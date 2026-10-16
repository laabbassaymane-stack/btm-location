import 'server-only'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { neon } from '@neondatabase/serverless'
import { defaultSiteContent, type SiteContent } from './site-content'

type Row = Record<string, unknown>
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

export async function query(statement: string, parameters: (string | number | null)[] = []): Promise<Row[]> {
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

// All statements commit together. Used for operation ledgers, immutable documents and private files.
export async function queryTransaction(statements:{sql:string;parameters:(string|number|null)[]}[]):Promise<Row[][]>{
 if(process.env.DATABASE_URL){const sql=neon(process.env.DATABASE_URL);return await sql.transaction(statements.map(s=>sql.query(s.sql,s.parameters))) as Row[][]}
 if(process.env.VERCEL)throw new CmsStoreError('Connectez une base PostgreSQL persistante.')
 const db=await sqlite();db.exec('BEGIN IMMEDIATE');try{const results=statements.map(s=>{const prepared=db.prepare(s.sql.replace(/\$\d+/g,'?'));return /\bRETURNING\b|^\s*SELECT\b/i.test(s.sql)?prepared.all(...s.parameters) as Row[]:(prepared.run(...s.parameters),[])});db.exec('COMMIT');return results}catch(error){db.exec('ROLLBACK');throw error}
}

import { BackendError, validOrigin } from '@/lib/admin-backend'
import { archivedContract, contractArchive } from '@/lib/contract-store'
import { contractPdf } from '@/lib/contract-pdf'
import { readDatabaseIds } from '@/lib/database-pages'
import { issueContract, issuedContractArchive, issuedContractPdf } from '@/lib/issued-contract-store'
import { limitedFormData } from '@/lib/limited-form-data'
import { operationsActor } from '@/lib/operations-store'
import { createClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'
const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
}

function failure(error: unknown) {
  if (error instanceof BackendError) return Response.json({ message: error.message }, { status: error.status, headers })
  console.error('Contract operation failed', error instanceof Error ? error.name : 'Unknown error')
  return Response.json({ message: 'Le service des contrats est indisponible. Réessayez.' }, { status: 503, headers })
}

export async function POST(request: Request) {
  try {
    if (!validOrigin(request)) throw new BackendError('Origine non autorisée.', 403)
    const actor = await operationsActor()
    let form
    try {
      form = await limitedFormData(request, 400_000, 'Contrat trop volumineux.')
    } catch {
      throw new BackendError('Formulaire invalide ou trop volumineux.', 400)
    }
    return Response.json(await issueContract(actor, form), { status: 201, headers })
  } catch (error) {
    return failure(error)
  }
}

export async function GET(request: Request) {
  try {
    const actor = await operationsActor()
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')
    if (id) {
      if (!/^[0-9a-f-]{36}$/.test(id)) throw new BackendError('Contrat introuvable.', 404)
      let document = searchParams.get('legacy') === '1' ? null : await issuedContractPdf(id)
      if (!document) {
        const legacy = await archivedContract(id)
        if (actor.role !== 'owner') {
          const db = await createClient()
          const { data, error } = await db.from('reservations').select('id').eq('id', legacy.reservationId).maybeSingle()
          if (error) throw new BackendError('Accès au dossier indisponible.', 503)
          if (!data) throw new BackendError('Contrat introuvable.', 404)
        }
        document = { reference: legacy.reference, bytes: new Uint8Array(await contractPdf(legacy)) }
      }
      const preview = searchParams.get('view') === '1'
      const disposition = preview ? 'inline' : 'attachment'
      // Explicit downloads should not be dispatched to the browser's inline PDF handler.
      const contentType = !preview && searchParams.get('download') === '1' ? 'application/octet-stream' : 'application/pdf'
      return new Response(new Uint8Array(document.bytes), {
        headers: { ...headers, 'Content-Type': contentType, 'Content-Length': String(document.bytes.byteLength),
          'Content-Disposition': `${disposition}; filename="Contrat-${document.reference.replace(/[^a-z0-9_-]/gi, '-').slice(0, 80)}.pdf"` },
      })
    }
    const [items, archived] = await Promise.all([issuedContractArchive(), contractArchive()])
    let visible: Set<string> | undefined
    if (actor.role !== 'owner' && archived.length) {
      const db = await createClient()
      const reservations = await readDatabaseIds(archived.map(item => item.reservationId), (ids, after, size) => {
        let page = db.from('reservations').select('id').in('id', ids).order('id').limit(size)
        if (after) page = page.gt('id', after)
        return page
      })
      visible = new Set(reservations.map(row => row.id))
    }
    const legacy = archived.filter(item => !visible || visible.has(item.reservationId)).map(item => ({
      id: item.id, reference: item.reference, customer: item.client, issuedAt: item.signedAt, legacy: true,
    }))
    return Response.json({ items: [...items, ...legacy].sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)) }, { headers })
  } catch (error) {
    return failure(error)
  }
}

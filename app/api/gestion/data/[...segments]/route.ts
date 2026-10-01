import { backendEndpoint, backendFetch, backendJson, currentStaff, publicError, unwrapList, validOrigin } from '@/lib/admin-backend'
import { bookingStatusLabel, vehicleStatusLabel } from '@/lib/admin-types'

const resources = ['reservations','vehicles','clients','payments','users'] as const
type Resource = typeof resources[number]

async function handle(request: Request, params: Promise<{ segments: string[] }>) {
  if (request.method !== 'GET' && !validOrigin(request)) return Response.json({ message:'Origine non autorisée.' }, { status:403 })
  try {
    const { segments } = await params
    const [resource, id] = segments
    if (!resources.includes(resource as Resource) || segments.length > 2) return Response.json({ message:'Ressource inconnue.' }, { status:404 })
    const { token, user } = await currentStaff()
    const owner = user.role === 'owner'
    const method = request.method
    const allowed = method === 'GET' && !id && (resource !== 'users' || owner)
      || method === 'PATCH' && Boolean(id) && (resource === 'reservations' || resource === 'vehicles' && owner)
      || method === 'POST' && !id && resource === 'payments'
    if (!allowed) return Response.json({ message:'Action non autorisée pour ce rôle.' }, { status:403 })
    let body: Record<string, unknown> | undefined
    if (method !== 'GET') {
      const input = await request.json().catch(() => null)
      if (!input || typeof input !== 'object' || Array.isArray(input)) return Response.json({ message:'Données invalides.' }, { status:400 })
      if (resource === 'reservations') {
        if (typeof input.status !== 'string' || !(input.status in bookingStatusLabel) || typeof input.notes !== 'string' || input.notes.length > 5000) {
          return Response.json({ message:'Statut ou note de réservation invalide.' }, { status:400 })
        }
        body = { status:input.status, notes:input.notes }
      }
      if (resource === 'vehicles') {
        const price = Number(input.dailyPriceDh)
        if (!Number.isFinite(price) || price <= 0 || typeof input.status !== 'string' || !(input.status in vehicleStatusLabel)) {
          return Response.json({ message:'Tarif ou état de véhicule invalide.' }, { status:400 })
        }
        body = { dailyPriceDh:price, status:input.status }
      }
      if (resource === 'payments') {
        const amount = Number(input.amountDh)
        if (typeof input.reservationId !== 'string' || !input.reservationId || !Number.isFinite(amount) || amount <= 0 || !['cash','transfer','terminal'].includes(String(input.method))) return Response.json({ message:'Paiement manuel invalide.' }, { status:400 })
        body = { reservationId:input.reservationId, amountDh:amount, method:input.method, source:'manual' }
      }
    }
    const response = await backendFetch(backendEndpoint(resource as Resource, id), token, { method, ...(body ? { body:JSON.stringify(body) } : {}) })
    const payload = await backendJson(response)
    return Response.json(method === 'GET' ? unwrapList(payload) : payload ?? {}, { headers:{ 'Cache-Control':'no-store' } })
  } catch (error) { return publicError(error) }
}

type RouteContext = { params: Promise<{ segments: string[] }> }
export const GET = (request: Request, context: RouteContext) => handle(request, context.params)
export const POST = (request: Request, context: RouteContext) => handle(request, context.params)
export const PATCH = (request: Request, context: RouteContext) => handle(request, context.params)

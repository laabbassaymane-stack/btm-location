import { validOrigin } from '@/lib/admin-backend'
import { publicContent } from '@/lib/cms-store'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { parseStaffBooking, staffBookingQuote } from '@/lib/staff-booking'
import type { Json } from '@/types/database.types'
import { loadAmendment, saveAmendment } from '@/lib/staff-amendment-server'
import { readDatabaseRows } from '@/lib/database-pages'

async function staff() {
  const db = await createClient()
  const { data, error } = await db.auth.getUser()
  if (error || !data.user) return { error: Response.json({ message:'Connexion requise.' }, { status:401 }) }
  const profile = await db.from('profiles').select('role,is_active').eq('id',data.user.id).single()
  if (profile.error || !profile.data?.is_active || !['owner','receptionist'].includes(profile.data.role)) return { error:Response.json({ message:'Accès non autorisé.' }, { status:403 }) }
  return { id:data.user.id }
}
export async function GET(request:Request) {
  const actor = await staff()
  if (actor.error) return actor.error
  try {
    if(new URL(request.url).searchParams.has('id'))return await loadAmendment(request)
    const db = createAdminClient()
    const [content, vehicles, customers] = await Promise.all([
      publicContent(), readDatabaseRows((after,size)=>{let q=db.from('vehicles').select('id,brand,model,slug,registration_number').eq('status','active').order('id').limit(size);if(after)q=q.gt('id',after);return q}),
      readDatabaseRows((after,size)=>{let q=db.from('customers').select('id,full_name,phone,email').neq('status','blocked').order('id').limit(size);if(after)q=q.gt('id',after);return q}),
    ])
    return Response.json({ pickupLocations:content.pickupLocations, rentalOptions:content.rentalOptions, payment:content.agency.payment,
      vehicles:vehicles.sort((a,b)=>a.brand.localeCompare(b.brand)||a.id.localeCompare(b.id)), customers:customers.sort((a,b)=>a.full_name.localeCompare(b.full_name)||a.id.localeCompare(b.id)) }, { headers:{'Cache-Control':'private, no-store'} })
  } catch { return Response.json({ message:'Impossible de charger le formulaire.' }, { status:503 }) }
}
export async function PATCH(request:Request) {
  if(!validOrigin(request))return Response.json({message:'Origine non autorisée.'},{status:403})
  const actor=await staff()
  if(actor.error)return actor.error
  try{return await saveAmendment(request,actor.id!)}catch{return Response.json({message:'Impossible de préparer la modification. Aucune modification enregistrée.'},{status:503})}
}
export async function POST(request: Request) {
  if (!validOrigin(request)) return Response.json({ message:'Origine non autorisée.' }, { status:403 })
  const actor = await staff()
  if (actor.error) return actor.error
  const raw = await request.text()
  if (raw.length > 20_000) return Response.json({ message:'Demande trop volumineuse.' }, { status:413 })
  let input, body
  try { body = JSON.parse(raw); input = parseStaffBooking(body) }
  catch (error) { return Response.json({ message:error instanceof SyntaxError ? 'Données invalides.' : error instanceof Error ? error.message : 'Données invalides.' }, { status:400 }) }
  const db = createAdminClient()
  if (body.preview !== true) {
    const existing = await db.from('reservations').select('id,booking_reference,status,created_by,staff_creation_request').eq('staff_creation_key',input.requestKey).maybeSingle()
    if (existing.error) return Response.json({ message:'La création des réservations doit être activée par la nouvelle migration.' }, { status:503 })
    if (existing.data) {
      if (existing.data.created_by !== actor.id || JSON.stringify(parseStaffBooking(existing.data.staff_creation_request,0)) !== JSON.stringify(input)) return Response.json({ message:'Ce dossier a déjà été enregistré. Rechargez la liste.' }, { status:409 })
      return Response.json({ id:existing.data.id, reference:existing.data.booking_reference, status:existing.data.status }, { headers:{'Cache-Control':'no-store'} })
    }
  }
  try {
    if (input.customerId) {
      const customer = await db.from('customers').select('full_name,phone,email,status').eq('id',input.customerId).single()
      if (customer.error || customer.data.status === 'blocked') return Response.json({ message:'Client indisponible ou bloqué.' }, { status:409 })
      if (customer.data.full_name !== input.customer.name || customer.data.phone !== input.customer.phone || (customer.data.email ?? '') !== input.customer.email) return Response.json({ message:'Les coordonnées du client ont changé. Sélectionnez-le à nouveau.' }, { status:409 })
    }
    const [content, vehicle] = await Promise.all([publicContent(), db.from('vehicles').select('id,daily_rate,security_deposit,status').eq('id',input.vehicleId).single()])
    if (vehicle.error || vehicle.data.status !== 'active') return Response.json({ message:'Véhicule indisponible.' }, { status:409 })
    const quote = staffBookingQuote(input,vehicle.data,content)
    if (body.preview === true) return Response.json({ quote }, { headers:{'Cache-Control':'no-store'} })
    if (JSON.stringify(body.quote) !== JSON.stringify(quote)) return Response.json({ message:'Le tarif a changé ou le récapitulatif est périmé. Vérifiez le nouveau calcul.' }, { status:409 })
    const result = await db.rpc('create_staff_reservation', { p_actor:actor.id, p_request:input as unknown as Json, p_quote:quote as unknown as Json })
    if (result.error) {
      const messages:Record<string,string> = { vehicle_unavailable:'Ce véhicule n’est plus disponible pour ces dates.', staff_required:'Ce compte n’est plus autorisé.', customer_blocked:'Ce client est bloqué.', customer_changed:'Les coordonnées du client ont changé. Sélectionnez-le à nouveau.', rate_changed:'Le tarif a changé. Recalculez le prix.', request_key_reused:'Cette tentative a déjà été utilisée pour un autre dossier.' }
      return Response.json({ message:messages[result.error.message] ?? 'Impossible de créer la réservation.' }, { status:result.error.code === '42501' ? 403 : result.error.code === 'P0001' || result.error.code === '23P01' ? 409 : 503 })
    }
    return Response.json(result.data?.[0], { status:201, headers:{'Cache-Control':'no-store'} })
  } catch { return Response.json({ message:'Impossible de préparer la réservation. Vérifiez les informations et réessayez.' }, { status:400 }) }
}

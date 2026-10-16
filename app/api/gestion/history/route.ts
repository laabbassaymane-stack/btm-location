import { createClient } from '@/lib/supabase/server'
import { auditCategories, parseAuditFilters, projectAuditEvent } from '@/lib/audit-history'
import { readDatabaseRows } from '@/lib/database-pages'

export const runtime='nodejs'
const respond=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
export async function GET(request:Request) {
  try {
    const db=await createClient()
    const auth=await db.auth.getUser()
    if(auth.error||!auth.data.user)return respond({message:'Connexion requise.'},401)
    const profile=await db.from('profiles').select('role,is_active').eq('id',auth.data.user.id).single()
    if(profile.error||!profile.data?.is_active||profile.data.role!=='owner')return respond({message:'Historique réservé au propriétaire.'},403)
    let filters
    try {filters=parseAuditFilters(new URL(request.url).searchParams)} catch(error) {return respond({message:(error as Error).message},400)}
    let query=db.from('audit_logs').select('id,table_name,record_id,action,changed_at,changed_by,old_data,new_data')
      .in('table_name',filters.category?[filters.category]:Object.keys(auditCategories)).order('id',{ascending:false}).limit(51)
    if(filters.actor)query=query.eq('changed_by',filters.actor)
    if(filters.cursor)query=query.lt('id',filters.cursor)
    if(filters.fromIso)query=query.gte('changed_at',filters.fromIso)
    if(filters.toIso)query=query.lt('changed_at',filters.toIso)
    if(filters.reference) {
      const booking=await db.from('reservations').select('id').eq('booking_reference',filters.reference).maybeSingle()
      if(booking.error)throw new Error('lookup')
      if(!booking.data)return respond({items:[],nextCursor:null,actors:[]})
      const id=booking.data.id
      const related=await Promise.all(['payments','guarantee_entries','guarantee_deductions','payment_adjustments'].map(table=>readDatabaseRows((after,size)=>{
        let relation=db.from(table as 'payments').select('id').eq('reservation_id',id).order('id').limit(size)
        if(after)relation=relation.gt('id',after)
        return relation
      },1000)))
      const ids=[id,...related.flatMap(result=>result.map(row=>row.id))]
      query=query.in('record_id',ids)
    }
    const result=await query
    if(result.error)throw new Error('audit')
    const rows=result.data.slice(0,50)
    const names=await db.from('profiles').select('id,full_name').in('role',['owner','receptionist']).order('full_name')
    if(names.error)throw new Error('names')
    // Small bank-verification snapshots have no reservation_id. Resolve them
    // with session-bound reads, never a service-role bypass of owner RLS.
    const related=await Promise.all(['payments','guarantee_entries','guarantee_deductions','payment_adjustments'].map(async table=>{
      const ids=rows.filter(row=>row.table_name===table).map(row=>row.record_id)
      if(!ids.length)return {data:[],error:null}
      return db.from(table as 'payments').select('id,reservation_id').in('id',ids)
    }))
    if(related.some(result=>result.error))throw new Error('relations')
    const recordToBooking=new Map(related.flatMap(result=>(result.data??[]).map(row=>[row.id,row.reservation_id] as const)))
    const snapshot=(value:unknown)=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{}
    const bookingId=(row:typeof rows[number])=>row.table_name==='reservations'?row.record_id:String(snapshot(row.new_data).reservation_id??snapshot(row.old_data).reservation_id??recordToBooking.get(row.record_id)??'')
    const ids=[...new Set(rows.map(bookingId).filter(Boolean))]
    const bookings=ids.length?await db.from('reservations').select('id,booking_reference').in('id',ids):{data:[],error:null}
    if(bookings.error)throw new Error('bookings')
    const refs=new Map((bookings.data??[]).map(row=>[row.id,row.booking_reference]))
    return respond({items:rows.map(row=>projectAuditEvent(row,
      names.data.find(person=>person.id===row.changed_by)?.full_name??(row.changed_by?'Ancien membre / acteur non disponible':'Serveur / automatisation'),
      refs.get(bookingId(row))??String(snapshot(row.new_data).booking_reference??snapshot(row.old_data).booking_reference??'Dossier non disponible'))),
      nextCursor:result.data.length>50?rows.at(-1)!.id:null,actors:names.data.map(person=>({id:person.id,name:person.full_name}))})
  } catch {return respond({message:'Historique indisponible. Aucun enregistrement n’a été modifié.'},503)}
}

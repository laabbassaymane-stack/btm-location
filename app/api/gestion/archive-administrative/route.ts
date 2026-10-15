import { createClient } from '@/lib/supabase/server'
import {createAdminClient} from '@/lib/supabase/admin'
import { administrativeArchiveFilename, createAdministrativeArchive, readAdministrativeBatches, type AdministrativeArchiveData } from '@/lib/admin-archive'

export const runtime='nodejs'
export async function GET(){
  try{
    const db=await createClient()
    const auth=await db.auth.getUser()
    if(auth.error||!auth.data.user)return Response.json({message:'Connexion requise.'},{status:401})
    const profile=await db.from('profiles').select('role,is_active,full_name').eq('id',auth.data.user.id).single()
    if(profile.error||!profile.data?.is_active||profile.data.role!=='owner')return Response.json({message:'Archive réservée au propriétaire.'},{status:403})
    const [vehicles,customers,reservations,payments,guaranteeEntries,guaranteeDeductions,paymentAdjustments,auditLogs]=await Promise.all([
      readAdministrativeBatches((from,to)=>db.from('vehicles').select('id,slug,brand,model,registration_number,category,status,daily_rate,security_deposit,extra_km_rate,included_km,fuel,transmission,seats,doors,luggage,air_conditioning,production_year,color,is_demo,display_order,created_at,updated_at').order('id').range(from,to)),
      readAdministrativeBatches((from,to)=>db.from('customers').select('id,full_name,phone,email,status,created_at,updated_at').order('id').range(from,to)),
      readAdministrativeBatches((from,to)=>db.from('reservations').select('id,booking_reference,customer_id,vehicle_id,status,channel,locale,pickup_at,return_at,pickup_location,return_location,delivery_address,flight_number,daily_rate_locked,delivery_fee,discount_amount,required_advance,franchise_assurance_amount,total_amount,payment_mode,selected_options,pricing_snapshot,customer_message,internal_notes,contract_prepared_at,confirmed_at,cancelled_at,created_at,updated_at,created_by,updated_by').order('id').range(from,to)),
      readAdministrativeBatches((from,to)=>db.from('payments').select('id,reservation_id,direction,status,amount,method,provider,provider_status,external_reference,notes,received_at,completed_at,created_at,updated_at,recorded_by').order('id').range(from,to)),
      readAdministrativeBatches((from,to)=>db.from('guarantee_entries').select('id,reservation_id,kind,status,amount,method,reference,reason,recorded_by,created_at,verified_at').order('id').range(from,to)),
      readAdministrativeBatches((from,to)=>db.from('guarantee_deductions').select('id,reservation_id,amount,reason,evidence,status,requested_by,created_at,decided_by,decided_at,decision_reason').order('id').range(from,to)),
      readAdministrativeBatches((from,to)=>db.from('payment_adjustments').select('id,reservation_id,payment_id,kind,amount,reason,evidence,refund_method,external_reference,status,requested_by,created_at,decided_by,decided_at,decision_reason,resulting_payment_id,workflow_version,executed_by,executed_at,execution_reason').order('id').range(from,to)),
      readAdministrativeBatches((from,to)=>db.from('audit_logs').select('id,table_name,record_id,action,changed_at,changed_by,old_data,new_data').order('id').range(from,to)),
    ])
    // The session was checked above. Tokens, signatures and copies are excluded
    // from this administrative projection; private copies stay in their archive.
    const extensions=await readAdministrativeBatches((from,to)=>createAdminClient().from('signed_rental_extensions').select('id,reservation_id,status,approved_by,created_at,expires_at,signed_at,document,signature').order('id').range(from,to))
    const data:AdministrativeArchiveData={vehicles,customers,reservations,payments,guarantee_entries:guaranteeEntries,guarantee_deductions:guaranteeDeductions,payment_adjustments:paymentAdjustments,audit_logs:auditLogs,signed_rental_extensions:extensions}
    const generatedAt=new Date().toISOString()
    const body=JSON.stringify(createAdministrativeArchive(generatedAt,{id:auth.data.user.id,name:profile.data.full_name},data))
    return new Response(body,{headers:{
      'Content-Type':'application/json; charset=utf-8',
      'Content-Disposition':`attachment; filename="${administrativeArchiveFilename(generatedAt)}"`,
      'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
      'Content-Security-Policy':"default-src 'none'; sandbox",'Cross-Origin-Resource-Policy':'same-origin',
    }})
  }catch(error){
    const tooLarge=error instanceof Error&&error.message==='archive_too_large'
    return Response.json({message:tooLarge?'Archive trop volumineuse pour un téléchargement unique. Utilisez une sauvegarde serveur.':'Archive indisponible. Aucune donnée n’a été modifiée.'},{status:tooLarge?413:503,headers:{'Cache-Control':'private, no-store'}})
  }
}

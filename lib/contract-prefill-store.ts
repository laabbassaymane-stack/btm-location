import 'server-only'
import {query} from './cms-store'
import {createAdminClient} from './supabase/admin'
import {driverPrefill} from './practical-prefill'
import type {ContractDetails} from './contract-details'
import type {Contract} from './contract-types'

// Called only after the existing owner-only preparation check. Never saves or attests.
export async function previousDriverPrefill(customerId:string|undefined,reservation:string,saved:ContractDetails):Promise<{details:ContractDetails;reference:string;warning?:string}>{
 if(!customerId)return{details:{},reference:''}
 try{
 const bookings=await createAdminClient().from('reservations').select('id').eq('customer_id',customerId).neq('id',reservation)
 if(bookings.error)throw new Error('Historique indisponible')
 const ids=bookings.data.map(x=>x.id)
 if(!ids.length)return{details:{},reference:''}
 const rows=await query(`SELECT data FROM rental_contracts WHERE signed_at IS NOT NULL AND reservation_id IN (${ids.map((_,i)=>`$${i+1}`).join(',')}) ORDER BY signed_at DESC LIMIT 1`,ids)
 if(!rows.length)return{details:{},reference:''}
 const previous=JSON.parse(String(rows[0].data)) as Contract
 return{details:driverPrefill(saved,previous.details??{}),reference:previous.reference}
 }catch{return{details:{},reference:'',warning:'Préremplissage depuis le contrat précédent indisponible. Les données actuelles sont conservées ; complétez les champs manquants manuellement.'}}
}

import {operationsActor} from '@/lib/operations-store'
import {createAdminClient} from '@/lib/supabase/admin'
import {processConfirmationSms,smsConfiguration} from '@/lib/confirmation-sms-store'
import {validOrigin} from '@/lib/admin-backend'
import {cmsError} from '@/lib/cms-error'
export const runtime='nodejs'
export const maxDuration=60
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
export async function GET(request:Request){try{
 const actor=await operationsActor();if(actor.role!=='owner')return reply({message:'Accès réservé au propriétaire.'},403)
 const n=Number(new URL(request.url).searchParams.get('page')??1),page=Number.isSafeInteger(n)&&n>0?n:1
 const {data,count,error}=await createAdminClient().from('reservation_sms_notifications').select('id,status,payload,created_at,error_code',{count:'exact'}).order('created_at',{ascending:false}).order('id').range((page-1)*50,page*50-1)
 if(error)return reply({message:['42P01','PGRST205'].includes(error.code)?'SMS non activés : la configuration initiale reste à terminer.':'Suivi des SMS indisponible. Contactez le responsable du site.'},503)
 return reply({enabled:Boolean(smsConfiguration()),items:(data??[]).map(x=>({id:x.id,status:x.status,reference:String((x.payload as {reference?:string}).reference??''),createdAt:x.created_at,errorCode:x.error_code})),page,total:count??0})
}catch(e){return cmsError(e)}}
export async function POST(request:Request){if(!validOrigin(request))return reply({message:'Origine non autorisée.'},403);try{
 const actor=await operationsActor();if(actor.role!=='owner')return reply({message:'Accès réservé au propriétaire.'},403)
 const result=await processConfirmationSms();return reply({...result,message:result.enabled?'Traitement de la file SMS terminé.':'L’envoi SMS n’est pas encore configuré.'})
}catch{return reply({message:'Traitement SMS indisponible. Aucun statut de réservation n’a été modifié.'},503)}}

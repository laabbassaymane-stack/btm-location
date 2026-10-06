import {timingSafeEqual} from 'node:crypto'
import {processConfirmationSms} from '@/lib/confirmation-sms-store'
export const runtime='nodejs'
export const maxDuration=60
export async function GET(request:Request){
 const secret=process.env.CRON_SECRET??'',actual=request.headers.get('authorization')??'',expected='Bearer '+secret
 if(secret.length<32||Buffer.byteLength(actual)!==Buffer.byteLength(expected)||!timingSafeEqual(Buffer.from(actual),Buffer.from(expected)))return Response.json({message:'Accès non autorisé.'},{status:401})
 try{return Response.json(await processConfirmationSms(),{headers:{'Cache-Control':'private, no-store'}})}catch{return Response.json({message:'Traitement SMS indisponible.'},{status:503})}
}

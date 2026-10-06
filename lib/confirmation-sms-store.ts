import 'server-only'
import {createAdminClient} from './supabase/admin'
import {sendConfirmationSms,type SmsConfig} from './confirmation-sms'
export function smsConfiguration():SmsConfig|null {
 if(process.env.BTM_SMS_ENABLED!=='true')return null
 const accountSid=process.env.TWILIO_ACCOUNT_SID??'',authToken=process.env.TWILIO_AUTH_TOKEN??'',from=process.env.TWILIO_SMS_FROM??''
 return /^AC[0-9a-f]{32}$/i.test(accountSid)&&authToken&&from?{accountSid,authToken,from}:null
}
export async function processConfirmationSms(){
 const config=smsConfiguration()
 if(!config)return {enabled:false,processed:0}
 const db=createAdminClient(),claimed=await db.rpc('claim_reservation_confirmation_sms',{p_limit:3})
 if(claimed.error)throw new Error('sms_queue_unavailable')
 let processed=0
 for(const row of claimed.data??[]){
  const payload=row.payload as {reference:string;pickupAt:string;returnAt:string}
  const result=await sendConfirmationSms(config,{phone:row.phone,payload})
  const saved=await db.from('reservation_sms_notifications').update({status:result.status,processed_at:new Date().toISOString(),provider_id:result.providerId??null,error_code:result.errorCode??null}).eq('id',row.id).eq('status','processing')
  if(saved.error)throw new Error('sms_result_not_saved')
  processed++
 }
 return {enabled:true,processed}
}

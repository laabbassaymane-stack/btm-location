export function normalizeSmsPhone(raw:string) {
 const compact=raw.trim().replace(/[\s().-]/g,'')
 const phone=compact.startsWith('00')?'+'+compact.slice(2):/^0[67]\d{8}$/.test(compact)?'+212'+compact.slice(1):compact
 if(!/^\+[1-9]\d{7,14}$/.test(phone))throw new Error('invalid_phone')
 return phone
}
export function confirmationSms(payload:{reference:string;pickupAt:string;returnAt:string}) {
 const formatter=new Intl.DateTimeFormat('fr-FR',{timeZone:'Africa/Casablanca',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
 const date=(v:string)=>formatter.format(new Date(v)).replace(' ',' ').replace(',','')
 const reference=payload.reference.replace(/[^A-Za-z0-9-]/g,'').slice(0,40)
 return `BTM DRIVE: reservation ${reference} confirmee. Depart: ${date(payload.pickupAt)}. Retour: ${date(payload.returnAt)}. A bientot.`
}
export type SmsResult={status:'accepted'|'failed'|'unknown'|'skipped';providerId?:string;errorCode?:string}
export type SmsConfig={accountSid:string;authToken:string;from:string}
export async function sendConfirmationSms(config:SmsConfig,row:{phone:string;payload:{reference:string;pickupAt:string;returnAt:string}},request:typeof fetch=fetch):Promise<SmsResult>{
 let phone:string,body:string
 try{phone=normalizeSmsPhone(row.phone);body=confirmationSms(row.payload)}catch{return {status:'skipped',errorCode:'invalid_phone_or_dates'}}
 try{
  const result=await request(`https://api.twilio.com/2010-04-01/Accounts/${config.accountSid}/Messages.json`,{method:'POST',headers:{Authorization:'Basic '+Buffer.from(`${config.accountSid}:${config.authToken}`).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({To:phone,From:config.from,Body:body}),signal:AbortSignal.timeout(12000)})
  const data=await result.json().catch(()=>null)
  if(result.ok&&typeof data?.sid==='string'&&/^SM[0-9a-f]{32}$/i.test(data.sid))return {status:'accepted',providerId:data.sid}
  // Definite 4xx refusal is distinguishable from an uncertain 5xx/timeout.
  return {status:result.status>=400&&result.status<500?'failed':'unknown',errorCode:Number.isInteger(data?.code)?`twilio_${data.code}`:'provider_response'}
 }catch{return {status:'unknown',errorCode:'network_uncertain'}}
}

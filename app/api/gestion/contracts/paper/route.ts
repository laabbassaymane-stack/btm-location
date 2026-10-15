import {operationsActor,type OperationsActor} from '@/lib/operations-store'
import {limitedFormData} from '@/lib/limited-form-data'
import {createClient} from '@/lib/supabase/server'
import {createAdminClient} from '@/lib/supabase/admin'
import {getContract} from '@/lib/contract-store'
import {registerPaperContract} from '@/lib/paper-contract-store'
import {contractSigned,contractSignedAt} from '@/lib/contract-types'
import {contractPdf} from '@/lib/contract-pdf'
import {signatureDigest} from '@/lib/agency-signature'
import {missingContractDetails} from '@/lib/contract-details'
import {validOrigin,BackendError} from '@/lib/admin-backend'
import {cmsError} from '../../content/route'

export const runtime='nodejs'
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}
async function access(reservation:string,staff?:OperationsActor){
 const actor=staff??await operationsActor()
 if(!/^[0-9a-f-]{36}$/i.test(reservation))throw new BackendError('Réservation invalide.',400)
 const db=await createClient(),visible=await db.from('reservations').select('id').eq('id',reservation).maybeSingle()
 if(visible.error)throw new BackendError('Accès au dossier indisponible.',503)
 if(!visible.data)throw new BackendError('Réservation introuvable.',404)
 const booking=await createAdminClient().from('reservations').select('public_token').eq('id',reservation).single()
 if(booking.error||!booking.data)throw new BackendError('Réservation introuvable.',404)
 return{actor,token:booking.data.public_token}
}
export async function GET(request:Request){try{
 const url=new URL(request.url),reservation=url.searchParams.get('reservation')??'',{token}=await access(reservation)
 const contract=await getContract(reservation,token,true)
 if(url.searchParams.get('pdf')==='1')return new Response(new Uint8Array(await contractPdf(contract)),{headers:{...headers,'Content-Type':'application/pdf','Content-Disposition':`attachment; filename="BTM-${contractSigned(contract)?'contrat':'projet'}-${contract.reference.replace(/[^A-Za-z0-9_-]/g,'-')}.pdf"`}})
 return Response.json({id:contract.id,hash:signatureDigest(JSON.stringify(contract)),reference:contract.reference,signed:contractSigned(contract),method:contract.paperSignature?'paper':'digital',signedAt:contractSignedAt(contract),missing:contractSigned(contract)?[]:missingContractDetails(contract.details,new Date(),contract.returnAt,contract.pickupAt)},{headers})
 }catch(e){return cmsError(e)}}
export async function POST(request:Request){
 if(!validOrigin(request))return Response.json({message:'Origine non autorisée.'},{status:403,headers})
 try{
  const staff=await operationsActor()
  let form:FormData;try{form=await limitedFormData(request,4*1024*1024)}catch(e){throw new BackendError(e instanceof Error?e.message:'Copie invalide.',413)}
  const reservation=String(form.get('reservation')??''),{actor,token}=await access(reservation,staff),file=form.get('file')
  if(!(file instanceof File))throw new BackendError('Joignez la copie complète signée.',400)
  const contract=await registerPaperContract(actor,reservation,token,{id:String(form.get('id')??''),hash:String(form.get('hash')??''),confirmed:form.get('confirmed')==='true'},file)
  return Response.json({signed:true,method:'paper',signedAt:contractSignedAt(contract)},{headers})
 }catch(e){return cmsError(e)}
}

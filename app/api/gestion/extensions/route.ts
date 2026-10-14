import {operationsActor} from '@/lib/operations-store'
import {validOrigin,BackendError} from '@/lib/admin-backend'
import {cmsError} from '../content/route'
import {extensionList,extensionGet,createExtension,cancelExtension,acceptExtension,publicExtension} from '@/lib/rental-extension-store'
import {extensionPrint} from '@/lib/extension-print'
import {limitedFormData} from '@/lib/limited-form-data'
import {paperFileHash} from '@/lib/paper-contract-file'
export const runtime='nodejs'
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}
export async function GET(request:Request){try{
 const actor=await operationsActor(),url=new URL(request.url),id=url.searchParams.get('id')
 if(id){const e=await extensionGet(actor.id,id)
  if(url.searchParams.get('copy')==='1'){if(e.status!=='signed'||e.signature?.method!=='paper'||!e.paper_content)throw new BackendError('Copie indisponible.',404);const bytes=Buffer.from(e.paper_content,'base64');if(paperFileHash(bytes)!==e.signature.attachmentHash)throw new BackendError('Copie altérée.',503);return new Response(bytes,{headers:{...headers,'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="BTM-avenant-signe.pdf"'}})}
  if(url.searchParams.get('print')==='1')return new Response(extensionPrint(publicExtension(e)),{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; img-src data:; style-src 'unsafe-inline'; frame-ancestors 'none'"}})
  return Response.json({extension:publicExtension(e)},{headers})
 }
 const items=(await extensionList(actor.id,url.searchParams.get('reservation')??'')).map(e=>({...publicExtension(e),...(e.status==='awaiting_signature'?{url:`${url.origin}/reservation/prolongation?id=${e.id}&token=${e.token}`}:{})}))
 return Response.json({items},{headers})
 }catch(e){return cmsError(e)}}
export async function POST(request:Request){if(!validOrigin(request))return Response.json({message:'Origine non autorisée.'},{status:403,headers});try{
 const actor=await operationsActor()
 if(request.headers.get('content-type')?.startsWith('multipart/form-data')){
  let form:FormData;try{form=await limitedFormData(request,4*1024*1024)}catch{throw new BackendError('Copie trop volumineuse ou formulaire invalide.',413)}
  const file=form.get('file');if(!(file instanceof File))throw new BackendError('Joignez la copie complète signée.',400)
  const e=await acceptExtension(actor,String(form.get('id')??''),undefined,{documentHash:form.get('documentHash'),confirmed:form.get('confirmed')==='true'},file)
  return Response.json({extension:publicExtension(e)},{headers})
 }
 const raw=await request.text();if(raw.length>10000)throw new BackendError('Demande trop volumineuse.',413)
 const body=JSON.parse(raw)
 if(!body||typeof body!=='object'||Array.isArray(body))throw new BackendError('Données invalides.',400)
 if(actor.role!=='owner')throw new BackendError('Approbation réservée au propriétaire.',403)
 if(body.action==='cancel')return Response.json(await cancelExtension(actor.id,body.id),{headers})
 const e=await createExtension(actor.id,body)
 if(body.preview===true)return Response.json({review:e.document},{headers})
 return Response.json({extension:{...publicExtension(e),url:`${new URL(request.url).origin}/reservation/prolongation?id=${e.id}&token=${e.token}`}},{headers})
 }catch(e){return cmsError(e)}}

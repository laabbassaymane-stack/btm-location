import {extensionGet,acceptExtension,publicExtension} from '@/lib/rental-extension-store'
import {extensionPrint} from '@/lib/extension-print'
import {validOrigin,BackendError} from '@/lib/admin-backend'
import {cmsError} from '@/app/api/gestion/content/route'
import {paperFileHash} from '@/lib/paper-contract-file'
export const runtime='nodejs'
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}
export async function GET(request:Request){try{
 const url=new URL(request.url),e=await extensionGet(null,url.searchParams.get('id')??'',url.searchParams.get('token')??'')
 if(url.searchParams.get('copy')==='1'){if(e.status!=='signed'||e.signature?.method!=='paper'||!e.paper_content)throw new BackendError('Copie indisponible.',404);const bytes=Buffer.from(e.paper_content,'base64');if(paperFileHash(bytes)!==e.signature.attachmentHash)throw new BackendError('Copie altérée.',503);return new Response(bytes,{headers:{...headers,'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="BTM-avenant-signe.pdf"'}})}
 if(url.searchParams.get('print')==='1')return new Response(extensionPrint(publicExtension(e)),{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; img-src data:; style-src 'unsafe-inline'; frame-ancestors 'none'"}})
 return Response.json({extension:publicExtension(e)},{headers})
 }catch(e){return cmsError(e)}}
export async function POST(request:Request){if(!validOrigin(request))return Response.json({message:'Origine non autorisée.'},{status:403,headers});try{
 const raw=await request.text();if(raw.length>400000)throw new BackendError('Signature trop volumineuse.',413)
 const body=JSON.parse(raw);if(!body||typeof body!=='object'||Array.isArray(body))throw new BackendError('Données invalides.',400)
 const url=new URL(request.url),e=await acceptExtension(null,url.searchParams.get('id')??'',url.searchParams.get('token')??'',body)
 return Response.json({extension:publicExtension(e)},{headers})
 }catch(e){return cmsError(e)}}

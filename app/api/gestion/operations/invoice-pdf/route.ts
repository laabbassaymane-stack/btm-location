import {BackendError} from '@/lib/admin-backend'
import {invoicePdf} from '@/lib/invoice-pdf'
import {operationById,operationsActor,requireOperationAccess} from '@/lib/operations-store'
import {cmsError} from '../../content/route'

export const runtime='nodejs'

export async function GET(request:Request){
  try{
    const actor=await operationsActor(),id=new URL(request.url).searchParams.get('id')??''
    if(!/^[0-9a-f-]{36}$/i.test(id))throw new BackendError('Facture introuvable.',404)
    const record=await operationById(id)
    if(record.kind!=='invoice')throw new BackendError('Facture introuvable.',404)
    requireOperationAccess(actor,record.kind)
    const bytes=await invoicePdf(record),body=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer
    const number=String(record.data.number||record.id).replace(/[^A-Za-z0-9_-]/g,'-')
    return new Response(body,{headers:{'Content-Type':'application/pdf','Content-Disposition':`attachment; filename="${number}.pdf"`,'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}})
  }catch(error){return cmsError(error)}
}

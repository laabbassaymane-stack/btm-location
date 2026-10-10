import {BackendError} from '@/lib/admin-backend'
import {cmsError} from '../../content/route'
import {operationById,operationsActor} from '@/lib/operations-store'
import {invoicePdf} from '@/lib/invoice-pdf'

export const runtime='nodejs'
export async function GET(request:Request){try{const actor=await operationsActor();if(actor.role!=='owner')throw new BackendError('Accès réservé au propriétaire.',403);const record=await operationById(new URL(request.url).searchParams.get('id')??'');if(record.kind!=='invoice')throw new BackendError('Facture introuvable.',404);const bytes=await invoicePdf(record),filename=`Facture-${String(record.data.number||record.id).replace(/[^A-Za-z0-9_-]/g,'_')}.pdf`;return new Response(Buffer.from(bytes),{headers:{'Content-Type':'application/pdf','Content-Disposition':`attachment; filename="${filename}"`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})}catch(error){return cmsError(error)}}

import {BackendError,validOrigin} from '@/lib/admin-backend'
import {limitedFormData} from '@/lib/limited-form-data'
import {operationsActor,operationById,operationsCatalog,operationFiles,saveOperation} from '@/lib/operations-store'
import {cmsError} from '../../content/route'

export const runtime='nodejs'
export async function POST(request:Request){
 if(!validOrigin(request))return Response.json({message:'Origine non autorisée.'},{status:403})
 try{
  const actor=await operationsActor()
  let form:FormData
  try{form=await limitedFormData(request,4*1024*1024)}catch{throw new BackendError('Copie trop volumineuse ou formulaire invalide (3 Mo maximum).',413)}
  const record=await operationById(String(form.get('id')??'')),file=form.get('file'),revision=Number(form.get('revision'))
  if(record.kind!=='inspection')throw new BackendError('Action réservée aux états des lieux.',400)
  if(!(file instanceof File)||form.get('confirmed')!=='true')throw new BackendError('Copie complète et confirmation de signature papier obligatoires.',400)
  if(!Number.isInteger(revision)||revision!==record.revision)throw new BackendError('Le constat a changé. Rechargez-le et faites signer sa version actuelle.',409)
  const saved=await saveOperation(actor,'inspection',{id:record.id,revision,data:{...record.data,status:'Validé',clientApproved:true},paperFile:file,paperConfirmed:true},await operationsCatalog())
  return Response.json({record:{...saved,files:await operationFiles(saved.id)}},{headers:{'Cache-Control':'private, no-store'}})
 }catch(e){return cmsError(e)}
}

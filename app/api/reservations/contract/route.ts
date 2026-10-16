import { getContract, signContract } from '@/lib/contract-store'
import { signatureDigest } from '@/lib/agency-signature'
import { contractPdf } from '@/lib/contract-pdf'
import { validOrigin, BackendError } from '@/lib/admin-backend'
import { cmsError } from '@/app/api/gestion/content/route'
import { dateTime } from '@/lib/admin-types'
import {contractSigned,contractSignedAt,type Contract} from '@/lib/contract-types'

function dateLabels(contract: Contract) {
  return Object.fromEntries([contract.pickupAt, contract.returnAt, contract.expiresAt,
    ...(contractSigned(contract) ? [contractSignedAt(contract)] : [])]
    .map(value => [value, dateTime(value)]))
}

export const runtime='nodejs'
export async function GET(request:Request){
  try{
    const url=new URL(request.url),reservation=url.searchParams.get('reservation')??'',token=url.searchParams.get('token')??''
    const contract=await getContract(reservation,token,url.searchParams.get('pdf')!=='1')
    if(url.searchParams.get('pdf')==='1'){
      if(!contractSigned(contract)&&url.searchParams.get('draft')!=='1')throw new BackendError('Signez le contrat avant de télécharger le PDF final.',409)
      const bytes=await contractPdf(contract)
      const reference=contract.reference.replace(/[^A-Za-z0-9_-]/g,'-').slice(0,80),filename=`BTM-${contractSigned(contract)?'contrat':'projet'}-${reference}.pdf`
      return new Response(new Uint8Array(bytes),{headers:{'Content-Type':'application/pdf','Content-Disposition':`${url.searchParams.get('preview')==='1'?'inline':'attachment'}; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}})
    }
    return Response.json({contract,dateLabels:dateLabels(contract),hash:signatureDigest(JSON.stringify(contract))},{headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}})
  }catch(error){return cmsError(error)}
}
export async function POST(request:Request){
  if(!validOrigin(request))return Response.json({message:'Origine non autorisée.'},{status:403})
  try{
    const raw=await request.text();if(raw.length>400_000)return Response.json({message:'Signature trop volumineuse.'},{status:413})
    const body=JSON.parse(raw),url=new URL(request.url)
    const contract=await signContract(url.searchParams.get('reservation')??'',url.searchParams.get('token')??'',body)
    return Response.json({contract,dateLabels:dateLabels(contract)},{headers:{'Cache-Control':'private, no-store'}})
  }catch(error){return cmsError(error)}
}

import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {operationsActor} from '@/lib/operations-store'
import {cmsError} from '@/lib/cms-error'

export const runtime='nodejs'

export async function GET(request:Request){
  try{
    await operationsActor()
    const pdf=await readFile(join(process.cwd(),'assets/guides/Guide_formation_BTM_DRIVE.pdf'))
    const download=new URL(request.url).searchParams.get('download')==='1'
    return new Response(new Uint8Array(pdf),{headers:{
      'Content-Type':'application/pdf',
      'Content-Disposition':`${download?'attachment':'inline'}; filename="Guide_formation_BTM_DRIVE.pdf"`,
      'Content-Length':String(pdf.byteLength),
      'Cache-Control':'private, no-store',
      'X-Content-Type-Options':'nosniff',
      'X-Frame-Options':'SAMEORIGIN',
    }})
  }catch(error){
    const response=cmsError(error)
    response.headers.set('Cache-Control','private, no-store')
    return response
  }
}

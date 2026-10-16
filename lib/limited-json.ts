export class JsonRequestError extends Error {
  constructor(message:string, public status:number) { super(message) }
}

/** Bound the received bytes, not the untrusted Content-Length advertisement. */
export async function limitedJson(request:Request, maximum:number, timeoutMs=10_000):Promise<unknown> {
  const oversized=()=>new JsonRequestError('Demande trop volumineuse.',413)
  if(Number(request.headers.get('content-length')??0)>maximum)throw oversized()
  const reader=request.body?.getReader()
  if(!reader)throw new JsonRequestError('Données invalides.',400)
  const chunks:Uint8Array[]=[]
  let total=0,timer:ReturnType<typeof setTimeout>|undefined
  const deadline=new Promise<never>((_resolve,reject)=>{
    timer=setTimeout(()=>reject(new JsonRequestError('Envoi interrompu. Réessayez.',408)),timeoutMs)
  })
  try {
    while(true){
      const {done,value}=await Promise.race([reader.read(),deadline])
      if(done)break
      total+=value.byteLength
      if(total>maximum)throw oversized()
      chunks.push(value)
    }
    try { return JSON.parse(new TextDecoder().decode(Buffer.concat(chunks))) }
    catch { throw new JsonRequestError('Données invalides.',400) }
  } catch(error) {
    void reader.cancel().catch(()=>{})
    if(error instanceof JsonRequestError)throw error
    throw new JsonRequestError('Envoi interrompu. Réessayez.',400)
  } finally { clearTimeout(timer) }
}

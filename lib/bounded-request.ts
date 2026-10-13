export async function boundedJsonRequest(url:string,init:RequestInit={},timeoutMs=15_000):Promise<{response:Response;body:any}> {
  const controller=new AbortController()
  const abort=()=>controller.abort()
  init.signal?.addEventListener('abort',abort,{once:true})
  if(init.signal?.aborted)controller.abort()
  let timer:ReturnType<typeof setTimeout>|undefined
  try {
    return await Promise.race([
      (async()=>{const response=await fetch(url,{...init,signal:controller.signal});const body=await response.json();return {response,body}})(),
      new Promise<never>((_,reject)=>{timer=setTimeout(()=>{reject(new Error('Le serveur ne répond pas. Vérifiez votre connexion puis réessayez.'));controller.abort()},timeoutMs)}),
    ])
  } finally {if(timer)clearTimeout(timer);init.signal?.removeEventListener('abort',abort)}
}

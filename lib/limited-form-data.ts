export async function limitedFormData(request:Request,maximum:number){
 if(Number(request.headers.get('content-length')??0)>maximum)throw new Error('Copie trop volumineuse (3 Mo maximum).')
 const reader=request.body?.getReader();if(!reader)throw new Error('Copie manquante.')
 const chunks:Uint8Array[]=[];let total=0
 while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>maximum){await reader.cancel();throw new Error('Copie trop volumineuse (3 Mo maximum).')}chunks.push(value)}
 return new Response(Buffer.concat(chunks),{headers:{'Content-Type':request.headers.get('content-type')??''}}).formData()
}

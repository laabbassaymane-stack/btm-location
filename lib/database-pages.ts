type Page<T>={data:T[]|null;error:unknown}

/** Read immutable primary-key order, avoiding offset shifts when new rows arrive. */
export async function readDatabaseRows<T extends {id:string}>(
  query:(after:string|null,size:number)=>PromiseLike<Page<T>>,
  maximum=20_000,
):Promise<T[]> {
  const rows:T[]=[]
  let after:string|null=null
  while(true){
    const result=await query(after,500)
    if(result.error||!result.data)throw new Error('database_history_unavailable')
    if(!result.data.length)return rows
    for(const row of result.data){
      if(!row.id||(after!==null&&row.id<=after))throw new Error('database_history_order_invalid')
      rows.push(row);after=row.id
      if(rows.length>maximum)throw new Error('database_history_too_large')
    }
  }
}

/** Small IN batches avoid URL limits and paged relation reads avoid server caps. */
export async function readDatabaseIds<T extends {id:string}>(
  ids:string[],query:(ids:string[],after:string|null,size:number)=>PromiseLike<Page<T>>,
):Promise<T[]> {
  const unique=[...new Set(ids)],rows:T[]=[]
  for(let offset=0;offset<unique.length;offset+=100){
    const batch=unique.slice(offset,offset+100)
    rows.push(...await readDatabaseRows((after,size)=>query(batch,after,size),100))
  }
  return rows
}

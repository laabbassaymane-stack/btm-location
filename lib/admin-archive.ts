export const administrativeArchiveSchema='btm-drive-administrative-archive'
export const administrativeArchiveVersion=1

export type AdministrativeArchiveData=Record<string,Record<string,unknown>[]>
type ArchiveReadResult={data:unknown[]|null;error:{message:string}|null}

export async function readAdministrativeBatches(
  query:(from:number,to:number)=>PromiseLike<ArchiveReadResult>,
  options:{batchSize?:number;maxRows?:number}={},
){
  const batchSize=options.batchSize??500,maxRows=options.maxRows??100_000
  const rows:Record<string,unknown>[]=[]
  for(let from=0;;){
    const result=await query(from,from+batchSize-1)
    if(result.error)throw new Error('archive_read_failed')
    const batch=(result.data??[]) as Record<string,unknown>[]
    if(!batch.length)return rows
    rows.push(...batch)
    if(rows.length>maxRows)throw new Error('archive_too_large')
    from+=batch.length
  }
}

const fields:Record<string,readonly string[]>={
  vehicles:['id','slug','brand','model','registration_number','category','status','daily_rate','security_deposit','extra_km_rate','included_km','fuel','transmission','seats','doors','luggage','air_conditioning','production_year','color','is_demo','display_order','created_at','updated_at'],
  customers:['id','full_name','phone','email','status','created_at','updated_at'],
  reservations:['id','booking_reference','customer_id','vehicle_id','status','channel','locale','pickup_at','return_at','pickup_location','return_location','delivery_address','flight_number','daily_rate_locked','delivery_fee','discount_amount','required_advance','franchise_assurance_amount','total_amount','payment_mode','selected_options','pricing_snapshot','customer_message','internal_notes','contract_prepared_at','confirmed_at','cancelled_at','created_at','updated_at','created_by','updated_by'],
  payments:['id','reservation_id','direction','status','amount','method','provider','provider_status','external_reference','notes','received_at','completed_at','created_at','updated_at','recorded_by'],
  guarantee_entries:['id','reservation_id','kind','status','amount','method','reference','reason','recorded_by','created_at','verified_at'],
  guarantee_deductions:['id','reservation_id','amount','reason','evidence','status','requested_by','created_at','decided_by','decided_at','decision_reason'],
  payment_adjustments:['id','reservation_id','payment_id','kind','amount','reason','evidence','refund_method','external_reference','status','requested_by','created_at','decided_by','decided_at','decision_reason','resulting_payment_id','workflow_version','executed_by','executed_at','execution_reason'],
  signed_rental_extensions:['id','reservation_id','status','approved_by','created_at','expires_at','signed_at','document','signature'],
}

const object=(value:unknown):Record<string,unknown>=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{}
const scalar=(value:unknown)=>value===null||['string','number','boolean'].includes(typeof value)
const optionFields=['id','unit','unitPriceDh','quantity','totalDh'] as const
const pricingFields=['currency','days','checkoutMethod','dailyRateDh','baseAmountDh','discountPercent','discountDh','rentalAmountDh','deliveryFeeDh','optionsTotalDh','totalAmountDh','requiredAdvanceDh','securityDepositDh'] as const
const pickScalars=(value:unknown,allowed:readonly string[])=>{
  const source=object(value)
  return Object.fromEntries(allowed.filter(key=>Object.hasOwn(source,key)&&scalar(source[key])).map(key=>[key,source[key]]))
}
const projectOptions=(value:unknown)=>Array.isArray(value)?value.filter(item=>item&&typeof item==='object'&&!Array.isArray(item)).map(item=>pickScalars(item,optionFields)):[]
const projectPricing=(value:unknown)=>{
  const source=object(value),pricing=pickScalars(source,pricingFields)
  if(Array.isArray(source.options))pricing.options=projectOptions(source.options)
  return pricing
}

export function projectAdministrativeRow(table:string,value:unknown){
  const source=object(value),allowed=fields[table]??[]
  return Object.fromEntries(allowed.filter(key=>Object.hasOwn(source,key)).map(key=>{
    if(table==='reservations'&&key==='selected_options')return [key,projectOptions(source[key])]
    if(table==='reservations'&&key==='pricing_snapshot')return [key,projectPricing(source[key])]
    if(table==='signed_rental_extensions'&&key==='document')return [key,pickScalars(source[key],['originalContractId','originalContractHash','reference','customerName','vehicleName','registration','agencyName','oldReturnAt','returnAt','days','dailyRate','dailyOptions','extraAmount','oldTotal','total','documentHash'])]
    if(table==='signed_rental_extensions'&&key==='signature')return [key,source[key]===null?null:pickScalars(source[key],['method','name','signedAt','recordedBy','attachmentHash'])]
    return [key,source[key]]
  }))
}

export function projectAdministrativeAudit(value:unknown){
  const source=object(value),table=String(source.table_name??'')
  return {
    id:source.id,table_name:table,record_id:source.record_id,action:source.action,
    changed_at:source.changed_at,changed_by:source.changed_by,
    old_data:source.old_data===null?null:projectAdministrativeRow(table,source.old_data),
    new_data:source.new_data===null?null:projectAdministrativeRow(table,source.new_data),
  }
}

export function createAdministrativeArchive(generatedAt:string,actor:{id:string;name:string},input:AdministrativeArchiveData){
  const data=Object.fromEntries(Object.entries(input).map(([table,rows])=>[
    table,table==='audit_logs'?rows.map(projectAdministrativeAudit):rows.map(row=>projectAdministrativeRow(table,row)),
  ]))
  return {
    schema:administrativeArchiveSchema,version:administrativeArchiveVersion,generatedAt,
    generatedBy:{id:actor.id,name:actor.name},
    notice:'Archive administrative privée en lecture seule. Elle exclut les secrets, jetons, clés techniques, numéros de pièces d’identité et pièces privées.',
    counts:Object.fromEntries(Object.entries(data).map(([table,rows])=>[table,rows.length])),data,
  }
}

export function administrativeArchiveFilename(generatedAt:string){
  return `BTM-archive-administrative-${generatedAt.replace(/[:.]/g,'-')}.json`
}

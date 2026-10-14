import {casablancaLocalTime} from './casablanca-time'
import {operationModules,type Operation,type OperationsCatalog} from './operations'

// Planning is not observation: never invent actual time, mileage, fuel or approval.
export function inspectionDrafts(catalog:OperationsCatalog,existing:Operation[]){
  const occupied=new Set(existing.filter(x=>x.kind==='inspection').map(x=>`${x.data.reservationId}:${x.data.phase}`))
  const drafts:{slot:string;data:Operation['data']}[]=[]
  for(const reservation of catalog.reservations){
    if(!['confirmed','active','in_progress'].includes(reservation.status))continue
    for(const phase of ['Départ','Retour']){
      const key=`${reservation.id}:${phase}`
      if(occupied.has(key))continue
      const data:Operation['data']={}
      for(const field of operationModules.inspection.fields)data[field.key]=field.type==='checkbox'?false:''
      Object.assign(data,{reservationId:reservation.id,phase,status:'Brouillon',clientName:reservation.customerName,actualVehicle:reservation.vehicleName,actualRegistration:reservation.registration,plannedDate:casablancaLocalTime(phase==='Départ'?reservation.pickup_at:reservation.return_at),automaticPlan:true})
      drafts.push({slot:`inspection:${key}`,data});occupied.add(key)
    }
  }
  return drafts
}

// Saving a staff form drops automaticPlan through parseOperation. A system
// refresh changes planned time only, never any observation or approval.
export function inspectionPlanRefreshes(catalog:OperationsCatalog,existing:Operation[],withFiles:Set<string>){
 return existing.flatMap(record=>{
  if(record.kind!=='inspection'||record.data.phase!=='Retour'||record.data.status!=='Brouillon'||record.signature||withFiles.has(record.id)||(record.data.automaticPlan!==true&&record.revision!==1))return []
  const observed=['date','mileage','fuel','damages','accessories','fuelFee','damageFee','cleaningFee','delayFee','extraKmFee']
  if(record.data.clientApproved===true||observed.some(key=>Boolean(record.data[key])))return []
  const booking=catalog.reservations.find(b=>b.id===record.data.reservationId)
  if(!booking||!['confirmed','active','in_progress'].includes(booking.status))return []
  const plannedDate=casablancaLocalTime(booking.return_at)
  if(record.data.plannedDate===plannedDate)return []
  return [{record,data:{...record.data,plannedDate,automaticPlan:true}}]
 })
}

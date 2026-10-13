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
      Object.assign(data,{reservationId:reservation.id,phase,status:'Brouillon',clientName:reservation.customerName,actualVehicle:reservation.vehicleName,actualRegistration:reservation.registration,plannedDate:casablancaLocalTime(phase==='Départ'?reservation.pickup_at:reservation.return_at)})
      drafts.push({slot:`inspection:${key}`,data});occupied.add(key)
    }
  }
  return drafts
}

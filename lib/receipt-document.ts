import {partnerPublicVehicle} from './partner-vehicle'

type VehicleSource = {
  actual_vehicle?: unknown
  vehicle?: {brand?: unknown;model?: unknown}|null
}

export function receiptVehicleLabel(snapshot:VehicleSource|null|undefined,current:VehicleSource){
  const actual=partnerPublicVehicle(snapshot?.actual_vehicle)??partnerPublicVehicle(current.actual_vehicle)
  if(actual)return actual.vehicleName
  for(const source of [snapshot,current]){
    const brand=typeof source?.vehicle?.brand==='string'?source.vehicle.brand.trim():''
    const model=typeof source?.vehicle?.model==='string'?source.vehicle.model.trim():''
    const label=[brand,model].filter(Boolean).join(' ')
    if(label)return label
  }
  return '-'
}

export function paymentReceiptNotice(status:string,demo=false):[string,string]{
  if(demo)return['Paiement simulé : aucune transaction réelle.',reservationState(status)]
  return['Ce document confirme le paiement.',reservationState(status)]
}

function reservationState(status:string){
  if(status==='confirmed')return 'La réservation est confirmée.'
  if(status==='active'||status==='in_progress')return 'La location est en cours.'
  if(status==='completed')return 'La location est terminée.'
  if(status==='cancelled')return 'La réservation est annulée.'
  return "La réservation reste soumise à la confirmation de l'agence."
}

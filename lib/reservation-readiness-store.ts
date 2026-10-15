import 'server-only'
import {operationRecords, signedReservationIds,privateFile} from './operations-store'
import {paperFileHash} from './paper-contract-file'
import {checkReservationReadiness} from './reservation-readiness'

export async function requireReservationReadiness(reservation:string,current:string,target:string) {
  if (!((current==='confirmed' && target==='in_progress') ||
    (current==='in_progress' && target==='completed'))) return
  const [inspections, signed] = await Promise.all([
    operationRecords('inspection'),
    target==='in_progress' ? signedReservationIds() : Promise.resolve([]),
  ])
  checkReservationReadiness(reservation,current,target,inspections,signed)
  const phase=target==='in_progress'?'Départ':'Retour'
  for(const record of inspections.filter(r=>r.data.reservationId===reservation&&r.data.phase===phase&&r.data.status==='Validé'&&r.paperSignature)){
    const file=await privateFile(record.paperSignature!.fileId)
    if(String(file.record_id)!==record.id||paperFileHash(Buffer.from(String(file.content),'base64'))!==record.paperSignature!.attachmentHash)throw new Error('Copie du constat signé indisponible ou altérée. Vérifiez le dossier avant de poursuivre.')
  }
}

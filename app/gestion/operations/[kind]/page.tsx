import {notFound} from 'next/navigation'
import {isOperationKind} from '@/lib/operations'
import {OperationsPage} from '@/components/operations-page'
export default async function Page({params,searchParams}:{params:Promise<{kind:string}>;searchParams:Promise<{dossier?:string;reservation?:string}>}){const[{kind},{dossier,reservation}]=await Promise.all([params,searchParams]);if(!isOperationKind(kind))notFound();return <OperationsPage kind={kind} initialRecordId={dossier} initialReservationId={reservation}/>}

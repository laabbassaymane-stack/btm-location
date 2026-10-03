import {notFound} from 'next/navigation'
import {isOperationKind} from '@/lib/operations'
import {OperationsPage} from '@/components/operations-page'
export default async function Page({params}:{params:Promise<{kind:string}>}){const{kind}=await params;if(!isOperationKind(kind))notFound();return <OperationsPage kind={kind}/>}

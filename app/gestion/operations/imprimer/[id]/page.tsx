import {OperationPrint} from '@/components/operation-print'
export default async function Page({params}:{params:Promise<{id:string}>}){const{id}=await params;return <OperationPrint id={id}/>}

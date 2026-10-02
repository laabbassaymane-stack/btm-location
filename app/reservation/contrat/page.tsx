import { ContractSigning } from '@/components/contract-signing'
export const metadata={title:'Votre contrat de location',robots:{index:false,follow:false},referrer:'no-referrer' as const}
export default async function Page({searchParams}:{searchParams:Promise<{reservation?:string;token?:string}>}){const params=await searchParams;return <ContractSigning reservation={params.reservation??''} token={params.token??''}/>}

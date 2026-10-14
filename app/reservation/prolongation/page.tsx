import {ExtensionSigning} from '@/components/extension-signing'
import {DocumentUnavailable} from '@/components/client/document-unavailable'
export const metadata={title:'Votre avenant de prolongation',robots:{index:false,follow:false},referrer:'no-referrer' as const}
export default async function Page({searchParams}:{searchParams:Promise<{id?:string;token?:string}>}){const p=await searchParams;if(!p.id||!p.token)return <DocumentUnavailable/>;return <ExtensionSigning key={`${p.id}:${p.token}`} id={p.id} token={p.token}/>}

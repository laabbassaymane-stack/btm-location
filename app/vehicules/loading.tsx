'use client'
import {useSite} from '@/components/site-provider'
import {uiCopy} from '@/components/ui-copy'

export default function Loading(){
 const {locale}=useSite()
 return <div className="container section" role="status" aria-live="polite"><p>{uiCopy[locale].loading}</p><div className="catalogue-skeletons" aria-hidden="true">{[1,2,3,4].map(i=><div className="catalogue-skeleton" key={i}/>)}</div></div>
}

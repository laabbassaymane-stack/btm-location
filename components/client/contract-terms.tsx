'use client'
import {useSite} from '../site-provider'

// Keep every character, including separators, from the authoritative terms.
export function ContractTerms({terms}:{terms:string}){
 const {t}=useSite(),parts=terms.split(/(\r?\n[ \t]*\r?\n)/),sections=[]
 for(let i=0;i<parts.length;i+=2){const section=parts[i]+(parts[i+1]??'');if(section)sections.push(section)}
 return <section className="document-terms"><h2>{t('conditions')}</h2>{sections.map((section,i)=><details key={i} className="document-clause"><summary>{t('docClauseSection').replace('{number}',String(i+1))}</summary><div className="document-terms-text" dir="auto">{section}</div></details>)}</section>
}

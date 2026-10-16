'use client'
import {useSite} from './site-provider'
import {uiCopy} from './ui-copy'

export function LicenceGuidance(){
 const {locale}=useSite()
 return <aside className="licence-guidance" role="note"><strong>{uiCopy[locale].licenceTitle}</strong><p>{uiCopy[locale].licence}</p></aside>
}

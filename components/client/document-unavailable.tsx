'use client'
import Link from 'next/link'
import {useSite} from '../site-provider'

export function DocumentUnavailable(){
 const {t}=useSite()
 return <section className="receipt-page client-document-page"><article className="receipt-document document-unavailable"><h1>{t('docUnavailableTitle')}</h1><p role="alert">{t('docUnavailableText')}</p><Link className="btn btn-red" href="/vehicules" referrerPolicy="no-referrer">{t('docReturnVehicles')}</Link></article></section>
}

'use client'
import Link from 'next/link'
import { useSite } from '@/components/site-provider'
export default function NotFound(){const {t}=useSite();return <div className="not-found container"><span className="eyebrow">404</span><h1>{t('notFound')}</h1><Link className="btn btn-red" href="/">{t('backHome')}</Link></div>}

import type { Metadata } from 'next'
import { AboutPage } from '@/components/info-pages'
export const metadata:Metadata={title:'À propos'}
export default function Page(){return <AboutPage/>}

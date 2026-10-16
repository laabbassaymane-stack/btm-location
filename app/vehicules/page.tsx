import type { Metadata } from 'next'
import { ClientCataloguePage } from '@/components/client/catalogue-page'
import {dictionary} from '@/lib/i18n'
export const metadata:Metadata={title:dictionary.fr.vehicles,description:dictionary.fr.clientCatalogueIntro}
export default function Page(){return <ClientCataloguePage/>}

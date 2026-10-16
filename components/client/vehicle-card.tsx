'use client'
import Link from 'next/link'
import Image from 'next/image'
import {Fuel,Settings2,Users,BriefcaseBusiness,ArrowRight} from 'lucide-react'
import {vehicleAlt,type Vehicle} from '@/lib/site-data'
import {money} from '@/lib/rental'
import {useSite} from '../site-provider'
import {carLabels} from '../shared'

export function ClientVehicleCard({vehicle,availability='unknown'}:{vehicle:Vehicle;availability?:'available'|'unknown'}){
 const {t,locale}=useSite(),labels=carLabels(vehicle,t)
 return <article className="client-vehicle-card">
  <Image src={vehicle.image} alt={vehicleAlt(vehicle,locale)} width={700} height={440} sizes="(max-width:600px) 92vw,(max-width:1024px) 44vw,30vw" unoptimized={vehicle.image.startsWith('http')}/>
  <div className="client-vehicle-content"><span className="client-card-category">{labels.category}</span><h3>{vehicle.brand} {vehicle.model}</h3>
   <p className="client-card-price"><strong>{money(vehicle.price)}</strong> <span>{t('clientPerDay')}</span></p>
   <ul className="client-card-specs"><li><Settings2 size={18} aria-hidden="true"/>{labels.transmission}</li><li><Fuel size={18} aria-hidden="true"/>{labels.fuel}</li><li><Users size={18} aria-hidden="true"/>{vehicle.seats} {t('clientSeats')}</li><li><BriefcaseBusiness size={18} aria-hidden="true"/>{vehicle.luggage} {t('clientBags')}</li></ul>
   <p className={availability==='available'?'client-card-available':'client-card-unknown'}>{t(availability==='available'?'clientAvailableDates':'clientAvailabilityUnknown')}</p>
   <Link href={`/vehicules/${vehicle.slug}`} className="btn btn-red">{t('clientViewCar')}<ArrowRight size={18} aria-hidden="true"/></Link>
  </div>
 </article>
}

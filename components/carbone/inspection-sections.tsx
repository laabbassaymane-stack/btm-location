'use client'
import {Children,isValidElement,type ReactNode} from 'react'
const sections=[{title:'Informations',keys:['reservationId','phase','date']},{title:'Kilométrage',keys:['mileage','extraKmFee']},{title:'Carburant',keys:['fuel','fuelFee']},{title:'État / dommages constatés',keys:['damages','accessories','damageFee','cleaningFee','delayFee']},{title:'Validation du client',keys:['clientName','clientApproved','status']}]
export function InspectionSections({enabled,children}:{enabled:boolean;children:ReactNode}){
 if(!enabled)return <div className="cb-form-grid">{children}</div>
 const fields=Children.toArray(children)
 return <div className="cb-inspection-sections">{sections.map((section,index)=><details className="cb-inspection-section" key={section.title} open onInvalidCapture={event=>{event.currentTarget.open=true}}><summary><span>{index+1}</span>{section.title}</summary><div className="cb-form-grid">{fields.filter(field=>isValidElement(field)&&section.keys.some(key=>String(field.key).endsWith('$'+key)))}</div></details>)}</div>
}

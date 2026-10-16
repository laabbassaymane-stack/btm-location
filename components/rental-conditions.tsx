import {rentalConditionsSections} from '@/lib/rental-conditions'

export function RentalConditions(){
 return <div lang="fr" dir="ltr">{rentalConditionsSections.map(section=><section key={section.id} aria-labelledby={`rental-${section.id}`}><h2 id={`rental-${section.id}`}>{section.title}</h2><p>{section.body}</p></section>)}</div>
}

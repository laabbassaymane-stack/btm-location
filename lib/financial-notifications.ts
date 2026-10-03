export type FinancialNotificationKind =
  | 'rental_transfer'
  | 'guarantee_transfer'
  | 'payment_adjustment'
  | 'guarantee_deduction'

export type FinancialNotification = {
  id:string
  kind:FinancialNotificationKind
  ownerOnly:boolean
  title:string
  description:string
  reservationReference:string
  createdAt:string
  dateLabel:string
  href:string
}

export type FinancialNotificationFeed = {
  items:FinancialNotification[]
  counts:{total:number;verification:number;ownerDecision:number}
}

export function prepareFinancialNotifications(
  groups:FinancialNotification[][],
  role:'owner'|'receptionist',
  limit=200,
):FinancialNotificationFeed {
  const items=groups.flat()
    .filter(item=>role==='owner'||!item.ownerOnly)
    .sort((a,b)=>new Date(b.createdAt).getTime()-new Date(a.createdAt).getTime())
    .slice(0,limit)
  const ownerDecision=items.filter(item=>item.ownerOnly).length
  return {items,counts:{total:items.length,verification:items.length-ownerDecision,ownerDecision}}
}

export const financialNotificationLabels:Record<FinancialNotificationKind,string>={
  rental_transfer:'Virement de location',
  guarantee_transfer:'Virement de franchise assurance',
  payment_adjustment:'Correction / remboursement',
  guarantee_deduction:'Retenue de franchise assurance',
}

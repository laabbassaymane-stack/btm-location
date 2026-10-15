export type FinancialNotificationKind =
  | 'rental_transfer'
  | 'guarantee_transfer'
  | 'payment_adjustment'
  | 'refund_execution'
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
  pagination:{page:number;pageSize:number;total:number;totalPages:number}
}

type FinancialNotificationCounts=FinancialNotificationFeed['counts']

type FinancialNotificationOptions={
  page?:number
  pageSize?:number
  counts?:FinancialNotificationCounts
  total?:number
}

export function prepareFinancialNotifications(
  groups:FinancialNotification[][],
  role:'owner'|'receptionist',
  options:FinancialNotificationOptions={},
):FinancialNotificationFeed {
  const scoped=groups.flat()
    .filter(item=>role==='owner'||!item.ownerOnly)
    .sort((a,b)=>new Date(b.createdAt).getTime()-new Date(a.createdAt).getTime())
  const page=Math.max(1,Math.trunc(options.page??1))
  const pageSize=Math.min(100,Math.max(1,Math.trunc(options.pageSize??50)))
  const offset=(page-1)*pageSize
  const ownerDecision=scoped.filter(item=>item.ownerOnly).length
  const counts=options.counts??{total:scoped.length,verification:scoped.length-ownerDecision,ownerDecision}
  const total=options.total??scoped.length
  return {
    items:scoped.slice(offset,offset+pageSize),
    counts,
    pagination:{page,pageSize,total,totalPages:Math.max(1,Math.ceil(total/pageSize))},
  }
}

export const financialNotificationLabels:Record<FinancialNotificationKind,string>={
  rental_transfer:'Virement de location',
  guarantee_transfer:'Virement de franchise assurance',
  payment_adjustment:'Correction / remboursement',
  refund_execution:'Remboursement autorisé',
  guarantee_deduction:'Retenue de franchise assurance',
}

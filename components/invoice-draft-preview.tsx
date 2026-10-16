import {moneyDh} from '@/lib/admin-types'

export type InvoiceDraftSummary={reference:string;vehicle:string;rentalTotal:number;extraTotal:number;total:number;paid:number;balance:number;missing:string[]}

export function InvoiceDraftPreview({summary}:{summary:InvoiceDraftSummary}){
  const amounts=[
    ['Location',summary.rentalTotal],
    ['Frais de retour approuvés',summary.extraTotal],
    ['Total à facturer',summary.total],
    ['Déjà réglé (location et frais)',summary.paid],
    ['Reste à régler',summary.balance],
  ] as const
  return <section className="cb-subpanel" aria-label="Récapitulatif avant émission">
    <h3>Vérifier les montants avant émission</h3>
    <p>{summary.reference} · {summary.vehicle}</p>
    <dl className="cb-detail-grid">{amounts.map(([label,amount])=><div key={label}><dt>{label}</dt><dd><strong>{moneyDh(amount)}</strong></dd></div>)}</dl>
    <p className="cb-help">Les règlements incluent les frais déjà réglés par retenue. La franchise assurance n’est pas ajoutée au prix de la location. Ces montants seront revérifiés par le serveur à l’émission ; aucun numéro n’est attribué à cette préparation.</p>
    {summary.missing.length>0?<p>À compléter : {summary.missing.join(' et ')}.</p>:null}
  </section>
}

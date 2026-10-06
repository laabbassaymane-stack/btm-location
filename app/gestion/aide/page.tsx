import type {Metadata} from 'next'
import {AdminHeading} from '@/components/admin-shell'
import {AdminErrorHelp} from '@/components/admin-error-help'

export const metadata:Metadata={title:'Guide et aide · Gestion'}
const guide='/api/gestion/guide'
export default function Page(){
  return <>
    <AdminHeading eyebrow="FORMATION ET ASSISTANCE" title="Guide et aide" description="Retrouvez les procédures pour utiliser le site et comprendre les messages de blocage."/>
    <div className="admin-card">
      <h2>Guide de formation BTM DRIVE</h2>
      <p>26 pages pour le propriétaire et les réceptionnistes : réservations, paiements, franchise assurance, contrats, départs et retours, véhicules partenaires et administration.</p>
      <div className="cms-inline">
        <a className="btn btn-red" href={guide} target="_blank" rel="noopener">Ouvrir le guide PDF</a>
        <a className="btn btn-ghost" href={`${guide}?download=1`} download>Télécharger le guide</a>
      </div>
      <p className="admin-hint">Édition du 6 octobre 2026. Le guide précise les fonctions nécessitant encore une activation, notamment les SMS.</p>
    </div>
    <div className="admin-card" id="erreurs">
      <h2>Une erreur ou un blocage ?</h2>
      <p>Retrouvez ci-dessous les messages fréquents, leur cause et les actions à effectuer. La page 24 du PDF contient aussi un résumé. Avant de réessayer, vérifiez la référence et l’état enregistré du dossier.</p>
      <div className="cms-inline">
        <a className="btn btn-dark" href={`${guide}#page=24`} target="_blank" rel="noopener">Messages de blocage : que faire ?</a>
        <a className="btn btn-ghost" href={`${guide}#page=8`} target="_blank" rel="noopener">Comment confirmer une réservation</a>
        <a className="btn btn-ghost" href={`${guide}#page=25`} target="_blank" rel="noopener">Les routines de l’agence</a>
      </div>
      <p className="admin-hint">Si le problème persiste, transmettez au responsable la référence, le message exact et l’action tentée. Ne partagez pas votre mot de passe ni le lien personnel de signature du client.</p>
    </div>
    <AdminErrorHelp/>
    <div className="admin-card">
      <h2>Consulter le guide sur cette page</h2>
      <p>Si votre navigateur ne permet pas la lecture intégrée, utilisez « Ouvrir le guide PDF » ou « Télécharger le guide ».</p>
      <iframe src={guide} title="Guide de formation BTM DRIVE" style={{width:'100%',height:'75vh',minHeight:420,border:'1px solid #ddd',borderRadius:8}}/>
    </div>
  </>
}

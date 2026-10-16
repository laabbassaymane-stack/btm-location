'use client'
import Link from 'next/link'
import { AdminHeading, AdminMessage, useAdmin } from './admin-shell'

const sections=[
  ['Véhicules','Identité, immatriculation, tarifs et état du parc.'],
  ['Clients','Nom et coordonnées minimales, sans numéros de pièces.'],
  ['Réservations','Périodes, prix, statuts et notes administratives.'],
  ['Paiements','Encaissements, remboursements et références comptables.'],
  ['Franchise assurance','Réceptions, restitutions, retenues et décisions.'],
  ['Historique sécurisé','Actions enregistrées avec snapshots filtrés.'],
]

export function AdminArchiveExport(){
  const {user}=useAdmin()
  return <>
    <AdminHeading eyebrow="PROTECTION DES DONNÉES" title="Archive administrative" description="Téléchargez une copie structurée des principales données Supabase de l’agence."/>
    {user?.role!=='owner'?<AdminMessage>Accès réservé au propriétaire.</AdminMessage>:<>
      <div className="cb-panel">
        <h2>Créer une archive JSON</h2>
        <p>Le téléchargement est généré au moment de la demande. Il est en lecture seule et ne modifie aucun dossier.</p>
        <div className="cb-detail-grid">{sections.map(([title,description])=><div key={title}><strong>{title}</strong><small>{description}</small></div>)}</div>
        <a className="cb-button cb-button-secondary" href="/api/gestion/archive-administrative" download>Télécharger l’archive administrative</a>
      </div>
      <div className="cb-panel">
        <h2>Limites et sécurité</h2>
        <p>Cette archive contient des données personnelles. Conservez-la dans un emplacement chiffré avec un accès limité au propriétaire.</p>
        <p>Les mots de passe, secrets, jetons publics, clés techniques, numéros de pièces d’identité, reçus figés et pièces privées sont exclus.</p>
        <p>Ce fichier facilite le contrôle administratif, mais ne remplace pas une sauvegarde complète de la base. La restauration automatique n’est pas disponible.</p>
        <Link className="cb-button cb-button-ghost" href="/gestion/rentabilite">Retour aux exports CSV</Link>
      </div>
    </>}
  </>
}

export function AdminArchiveShortcut(){
  const {user}=useAdmin()
  if(user?.role!=='owner')return null
  return <div className="cb-panel"><h2>Archive administrative</h2><p>Téléchargez une copie JSON privée des principales données de l’agence, distincte des exports comptables CSV.</p><Link className="cb-button cb-button-secondary" href="/gestion/sauvegardes">Ouvrir l’archive administrative</Link></div>
}

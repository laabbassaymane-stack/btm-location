'use client'

import { AdminHeading, AdminMessage, useAdmin } from '@/components/admin-shell'

export default function OwnerGuidePage() {
  const { user } = useAdmin()
  return <>
    <AdminHeading eyebrow="AIDE" title="Guide du propriétaire" description="Les étapes pour utiliser le site et résoudre les blocages connus." />
    {user?.role !== 'owner' || user.source === 'cms' ? <AdminMessage>Accès réservé au propriétaire.</AdminMessage> :
      <div className="cb-panel">
        <h2>Tout le site, étape par étape</h2>
        <p>Réservations, paiements, franchise assurance, contrats, départs et retours, factures, véhicules et administration.</p>
        <p>62 pages avec un sommaire cliquable, 38 fiches pratiques et 249 messages connus accompagnés de pistes de résolution.</p>
        <a className="cb-button cb-button-primary" href="/api/gestion/guide" download>Guide du propriétaire - Télécharger le PDF</a>
        <p className="cb-help">Édition du 11 octobre 2026. Le guide décrit les fonctions de cette version ; les étapes doivent être adaptées à l’état du dossier et aux autorisations disponibles.</p>
      </div>}
  </>
}

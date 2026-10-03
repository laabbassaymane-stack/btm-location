# Alertes financières

La page `/gestion/notifications-financieres` réunit les actions financières encore en attente sans créer de nouveau registre ni modifier les opérations existantes.

## Visibilité

- Propriétaire et réceptionniste : virements de location et de franchise assurance à vérifier.
- Propriétaire uniquement : demandes de correction/remboursement et demandes de retenue de franchise assurance à décider.
- Les contrôles de rôle sont appliqués dans `GET /api/gestion/financial-notifications`, en plus des politiques RLS existantes.

## Fonctionnement

La liste est calculée à la lecture depuis `payments`, `guarantee_entries`, `payment_adjustments` et `guarantee_deductions`. Les compteurs utilisent les totaux exacts de la base et la liste est paginée par groupes de 50 alertes, sans plafond silencieux par catégorie. Une opération disparaît automatiquement lorsqu’elle n’est plus en attente. Les liens ouvrent la section correspondante de la page Paiements; la page d’alertes reste en lecture seule.

Aucune migration n’est nécessaire et aucun fichier du workflow des véhicules partenaires ou de leur disponibilité n’est modifié.

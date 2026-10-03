# Modules d’exploitation de l’agence

Les nouveaux écrans sont accessibles dans le menu de `/gestion`.

| Écran | Usage | Accès |
| --- | --- | --- |
| Départs et retours | Constat, photos, kilométrage, carburant, accessoires, frais et signature du client | Personnel actif |
| Entretien / échéances | Travaux, documents véhicule, coûts, échéances date/km et immobilisations | Personnel actif ; immobilisations gérées par le propriétaire |
| Accidents / amendes | Réservation, conducteur, dossier assureur, échéance et pièces | Personnel actif |
| Documents clients | CIN/passeport/permis, contrôle, expiration et date de révision/suppression | Propriétaire |
| Agences partenaires | Véhicule extérieur, assurance, autorisation, période, coût et règlements | Propriétaire |
| Dépenses | Dépenses par voiture ou frais généraux | Propriétaire |
| Rentabilité / exports | Encaissements réels, coûts engagés/payés, marge de suivi et CSV | Propriétaire |
| Factures | Mentions de l’agence, émission numérotée, impression/PDF et CSV | Propriétaire |
| Frais de retour : règlements | Encaissements/remboursements des frais validés au retour | Propriétaire |
| Alertes | Départs/retours du jour, retards, impayés, signatures et échéances | Personnel ; alertes privées limitées au propriétaire |

## Parcours départ / retour

1. Créer un état des lieux lié à la réservation. Le client et le véhicule sont repris automatiquement.
2. Enregistrer un brouillon puis ajouter les photos privées.
3. Faire vérifier les observations et frais au client présent à l’agence, recueillir sa signature, cocher sa confirmation et choisir « Validé ».
4. Le constat, sa signature et ses pièces sont figés. Un retour validé exige un départ validé et un kilométrage/date cohérents.
5. Enregistrer les encaissements des frais de retour dans « Frais de retour : règlements ». Les paiements de location continuent à utiliser l’écran Paiements existant.

## Partenaires

La mise à disposition peut être préparée sans réservation, puis reliée à un dossier BTM DRIVE. La période doit couvrir la location et l’assurance sa date de retour. Les affectations qui se chevauchent pour une même immatriculation sont refusées. Le bouton « Reprendre ce véhicule dans le contrat BTM DRIVE » transfère l’identité du véhicule, l’agence et la franchise dans le brouillon de contrat. Le contrat client reste au nom de BTM DRIVE et affiche uniquement le véhicule réellement remis, son immatriculation et sa franchise. Le nom, le contact et l’autorisation du partenaire restent dans le dossier privé du propriétaire : ils ne sont ni transmis dans les nouveaux contrats clients ni imprimés dans leur PDF. Aucune clause automatique ne mentionne une agence partenaire. Les contrats déjà signés sont conservés sans modification. Après signature, les identifiants internes liés au véhicule remis ne peuvent plus être changés.

Le véhicule partenaire apparaît dans les listes et le planning de gestion. Le véhicule initial de la réservation reste conservé dans Supabase pour la disponibilité et l’historique ; ce module ne libère pas automatiquement ce véhicule et ne crée pas une réservation externe autonome.

## Facturation et rapports

Les factures sont uniques par réservation, numérotées par année et figées avec les coordonnées et montants utilisés à l’émission. Les identifiants IF/ICE/RC et les mentions bancaires se complètent dans « Mentions de facturation de BTM DRIVE ». Le taux de taxe est à saisir explicitement ; aucun taux n’est présumé. L’impression permet d’enregistrer un PDF depuis le navigateur.

Les frais de retour validés s’ajoutent au montant de la facture. Le solde imprimé est celui de l’émission. Les nouveaux règlements n’écrasent pas une facture déjà émise.

Les rapports excluent le prestataire de paiement `demo`, tiennent compte des remboursements et filtrent les encaissements par date de règlement. Les coûts d’entretien et de partenaires sont repris une seule fois : ne pas les ressaisir comme dépenses. La marge est un suivi des encaissements moins coûts engagés, pas un calcul comptable complet (amortissements/taxes non automatiquement calculés). Les CSV neutralisent les cellules pouvant être interprétées comme des formules.

## Stockage et sécurité

Les tables `agency_operations`, `agency_private_files`, `agency_operation_audit`, `agency_invoice_counters`, `agency_invoice_settings`, `agency_extra_balances`, `agency_partner_slots` et leurs verrous sont créées dans le stockage CMS existant. SQLite est utilisé en local, PostgreSQL via `DATABASE_URL` en production. Les écritures sensibles de fichiers, constats et règlements sont transactionnelles et contrôlent les versions. Les factures et règlements comptabilisés refusent modification et suppression.

Les fichiers privés sont conservés dans la base, jamais dans le répertoire public ou Vercel Blob public. JPEG, PNG et PDF sont autorisés après contrôle de la signature du fichier, dans la limite de 5 Mo par pièce, 20 pièces / 50 Mo par dossier. Les photos des constats acceptent seulement JPEG/PNG. La suppression d’un dossier client supprime aussi ses fichiers ; la date de révision déclenche une alerte mais pas de suppression automatique.

Les alertes sont actualisées toutes les minutes tant que la page est ouverte. Aucun SMS, email ou message WhatsApp automatique n’est envoyé. Le paiement en ligne reste une démonstration.

## Immobilisations et migration Supabase

Les immobilisations utilisent `vehicle_blocks`, donc le contrôle de disponibilité et les réservations existants les prennent en compte. Une réservation confirmée incompatible est refusée avant création du blocage. Si le calendrier refuse l’écriture, l’API signale explicitement que le dossier a été sauvegardé mais que l’immobilisation doit être corrigée et réessayée.

Appliquer `supabase/migrations/20261002190000_guard_maintenance_booking_conflicts.sql` au projet Supabase avant le déploiement. Son trigger utilise le même verrou de véhicule que les transactions de réservation et vérifie aussi les réservations temporaires (`reservation_holds`) ; il protège contre une réservation et un blocage créés simultanément. Cette migration n’a pas été appliquée depuis ce dépôt : le CLI a signalé `ProjectRefNotLinkedError`.

## Vérification

- `npm run test:operations` : validations, accès par rôle, constats figés, pièces privées, purges, encaissements concurrents, doubles affectations partenaires, factures et rentabilité.
- `npm run test:contracts` et `npm run test:signatures` : vérifications existantes et contrat avec champs indispensables avant signature.
- TypeScript, compilation Next.js, contrôle d’interface ordinateur/mobile et rendu imprimable à vérifier avant chaque publication.

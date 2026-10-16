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

Le dossier partenaire enregistré est une préparation interne ; il ne remplace pas encore le véhicule du planning. Le propriétaire choisit « Affecter et libérer la voiture initiale » après avoir confirmé le dossier et la réservation. Le remplacement est possible avant le départ et avant toute préparation du contrat. Les noms, plaques et franchise du véhicule réellement affecté proviennent ensuite du snapshot transactionnel de réservation pour le contrat, les constats et les listes.

Le véhicule initial reste dans l’historique et les prix restent inchangés. La colonne calculée `fleet_vehicle_id` devient nulle pendant l’affectation extérieure : les réservations publiques, les confirmations, les modifications de dates et les immobilisations utilisent cette occupation réelle. Les éventuels blocages de maintenance et les réservations des autres clients continuent de s’appliquer. La mise à disposition externe est protégée dans Supabase par une exclusion de périodes sur l’immatriculation normalisée. Une plaque du parc ne peut pas être déclarée comme voiture extérieure.

La franchise doit correspondre au montant déjà convenu dans la réservation. Aucun paiement ni mouvement de franchise n’est créé ou modifié. Les identifiants et la période du dossier fournisseur sont figés dès l’affectation ; les coûts et règlements partenaire restent modifiables. Les dates d’une réservation avec affectation extérieure ne peuvent pas être modifiées directement : revenir d’abord au véhicule initial, ou utiliser un futur avenant après préparation du contrat.

« Revenir à la voiture initiale » vérifie sa disponibilité et la réserve dans la même transaction avant de libérer l’affectation. Si elle a été réservée par un autre client, le retour est refusé et le partenaire reste affecté. Le dossier annulé reste archivé ; une nouvelle affectation utilise un nouveau dossier. À la clôture ou à l’annulation de la réservation, Supabase libère la période externe. Clôturer aussi le dossier fournisseur comme « Restitué » ou « Annulé » pour son suivi interne.

Si la réponse réseau est incertaine, réessayer la même affectation : la réservation conserve un seul remplacement. Le dossier reste figé tant que le résultat n’est pas connu, afin d’éviter de modifier une affectation qui aurait déjà été acceptée. Une erreur explicite sans affectation permet de corriger le dossier.

Appliquer `supabase/migrations/20261004100000_partner_vehicle_assignment.sql` avant de déployer cette branche. Cette migration est additive et ne modifie pas les migrations déjà appliquées. Elle n’est pas appliquée automatiquement à la base distante. Les anciennes locations ayant déjà un contrat préparé/signé conservent leur occupation historique ; cette version n’effectue aucune migration automatique de leur voiture.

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

Appliquer `supabase/migrations/20261003180000_guard_maintenance_booking_conflicts.sql` au projet Supabase avant le déploiement. Son trigger utilise le même verrou de véhicule que les transactions de réservation et vérifie aussi les réservations temporaires (`reservation_holds`) ; il protège contre une réservation et un blocage créés simultanément. Cette migration n’a pas encore été appliquée à la base distante.

## Vérification

- `npm run test:operations` : validations, accès par rôle, constats figés, pièces privées, purges, encaissements concurrents, doubles affectations partenaires, factures et rentabilité.
- `npm run test:contracts` et `npm run test:signatures` : vérifications existantes et contrat avec champs indispensables avant signature.
- TypeScript, compilation Next.js, contrôle d’interface ordinateur/mobile et rendu imprimable à vérifier avant chaque publication.

### Tests du remplacement partenaire

- `npm run test:partners` : contrôle des dossiers CMS et reprise sûre après une réponse réseau incertaine.
- Pour installer PostgreSQL embarqué dans le répertoire temporaire ignoré : `npm install --prefix tmp/partner-db-review --no-save --package-lock=false @electric-sql/pglite`.
- `npm run test:partners:db` : applique toutes les migrations dans une base PostgreSQL isolée et vérifie les exclusions, droits, réservations et retours. Aucun accès à la base distante.

L’affectation est autorisée uniquement avant le départ et avant préparation du contrat. La franchise du remplacement doit correspondre à celle convenue dans la réservation. Pour changer la période, revenir au véhicule initial, modifier la réservation, puis créer une nouvelle affectation.

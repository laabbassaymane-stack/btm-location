# Backend et espace de gestion

## Encaissements de location

- `GET /api/gestion/payments` : personnel actif, dernières 1 000 transactions, références/acteur/notes/dates/statut; aucune écriture directe.
- `POST /api/gestion/payments` : `reservationId`, `requestKey` UUID persisté, `amountDh` positif à deux décimales, `method` cash/transfer/terminal, `reference` obligatoire hors cash, `notes` facultatif. Reprise identique renvoie la même transaction; solde et paiements en attente contrôlés sous verrou en base. Référence bancaire/terminal active unique.
- `PATCH /api/gestion/payments` : `id`, `accept` booléen et `reason` (5–1 000 caractères), exclusivement pour un nouveau virement manuel en attente. Réception bancaire vérifiée/refusée par personnel actif, motif audité, aucune validation manuelle de paiement en ligne.
- `GET /api/gestion/payments?audit=UUID` : propriétaire actif uniquement; audit protégé avec acteur, horodatage, avant/après et motif. Aucun endpoint de suppression/correction libre.
- `GET /api/reservations/receipt?reservation=UUID&payment=UUID` : téléchargement PDF authentifié pour cette transaction validée; snapshot des nouveaux encaissements, montants actuels explicitement nommés pour anciens paiements sans snapshot. Le chemin public avec token reste compatible.
- Migration additive `20261002210000_staff_payment_collections.sql` à appliquer après dry-run. Ancien RPC `record_manual_payment` retiré à authenticated; POST historique délègue au nouveau validateur et exige la clé de tentative.
- Corrections et remboursements de location : circuit distinct avec demande documentée et décision propriétaire. La franchise assurance garde son propre circuit et n’est jamais mélangée aux paiements de location.

L’interface privée est disponible sous `/gestion/connexion`. L’intégration principale utilise Supabase Auth, Postgres, les politiques RLS et les fonctions SQL versionnées dans `supabase/migrations/`. L’ancienne configuration `ADMIN_*` reste facultative pour l’adaptateur historique, mais elle ne remplace pas les variables Supabase.

## Modification avant départ

Dans Réservations → Ouvrir, « Modifier la réservation » ouvre un formulaire séparé pour demandes/confirmations dont le départ est futur. Dates, lieux, adresse, vol et options sont modifiables; véhicule réservé, client, statut, notes, mode de paiement et encaissements ne sont pas modifiés par cette opération.

- `GET /api/gestion/reservations?id=UUID` : contexte minimal, version `updatedAt` et total payé. Avec `pickupAt`/`returnAt`, disponibilité privée excluant cette réservation, jamais une exclusion fournie à l’API publique.
- `PATCH /api/gestion/reservations` : `reservationId`, `expectedUpdatedAt`, UUID `requestKey`, motif 5–1000 caractères et nouvelles données. `preview:true` retourne le récapitulatif; sauvegarde avec ce `review` exact. Chaque édition invalide récapitulatif et clé; retry identique rejoue le résultat sans seconde écriture.
- Véhicule inchangé et tarif journalier verrouillé conservé. Options, lieux et réductions éditoriaux courants recalculés et affichés avant acceptation. Paiements achevés inchangés; différence et solde calculés, excédent payé explicite et sauvegarde bloquée tant qu’un remboursement est nécessaire.
- Aucun remplacement dans cet éditeur : lecture seule, rejet API et trigger de protection via la migration additive `20261002200000_lock_vehicle_on_reservation_edits.sql`. Un workflow dédié avec accord du client, prix/documentation et inspections sera conçu séparément. La migration précédente, déjà appliquée, n’est pas modifiée.
- Migration additive `20261002190000_amend_staff_reservations.sql` : RPC service-only, verrou réservation commun aux paiements/statuts/contrats, verrous véhicules ordonnés, disponibilité/maintenance/holds contrôlés à la sauvegarde, snapshots avant/après et audit `STAFF_AMEND` attribué au personnel actif. L’ancien checkout est invalidé, pas les reçus/token public. Paiement en cours et demande avec hold actif bloquent l’édition.
- Contrat déjà préparé (même non signé) : modification directe bloquée, avenant dédié non implémenté dans cette étape. La préparation du contrat prend le verrou Postgres avant le snapshot; les anciens contrats du stockage CMS local sont synchronisés au guard lors de leur accès/édition. Les installations doivent utiliser le même nouveau code; avant déploiement, les archives historiques de chaque stockage CMS doivent être recensées/synchronisées. Le stockage CMS local distinct sur deux machines n’est pas une archive de production partagée.
- Extension après départ, réouverture, changement de client, remboursement et avenant signé restent des actions séparées. La migration n’est pas appliquée automatiquement à la base distante.

## Configuration

Créer `.env.local` à partir de `.env.example` et renseigner :

- `NEXT_PUBLIC_SUPABASE_URL` : URL du projet Supabase.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` : clé publiable utilisée par les clients navigateur et serveur avec session utilisateur.
- `SUPABASE_SECRET_KEY` : clé secrète utilisée uniquement par les Route Handlers serveur qui doivent exécuter des transactions publiques contrôlées. Ne jamais l’exposer au navigateur.
- `DEMO_PAYMENT_OUTCOME` : résultat du paiement simulé (`success`, `refused`, `cancelled` ou `pending`).
- `DATABASE_URL` et `BLOB_READ_WRITE_TOKEN` : stockage persistant facultatif du contenu éditorial et de ses médias.

Sans `DATABASE_URL`, le contenu éditorial utilise SQLite dans `data/` en local. Sur Vercel, une base persistante est obligatoire. Les mots de passe et sessions du personnel sont toujours gérés par Supabase.

## Authentification et rôles

La connexion appelle Supabase Auth, puis vérifie dans `profiles` que le compte est actif et possède le rôle `owner` ou `receptionist`. Le Proxy rafraîchit la session, mais chaque Route Handler sensible revérifie aussi l’identité et le rôle près de la donnée.

- `owner` : accès à toutes les opérations de gestion, à l’équipe, aux véhicules et à l’éditeur de contenu.
- `receptionist` : accès opérationnel limité par les politiques et fonctions Supabase; aucune modification propriétaire.

## Routes de l’application

| Opération | Méthode | Route | Accès |
| --- | --- | --- | --- |
| Connexion | POST | `/api/gestion/login` | Public, identifiants Supabase requis |
| Session | GET | `/api/gestion/session` | Personnel authentifié |
| Déconnexion | POST | `/api/gestion/logout` | Personnel authentifié |
| Données de gestion | GET/PATCH/POST | `/api/gestion/data/[...segments]` | Selon rôle et ressource |
| Catalogue public | GET | `/api/vehicles` | Public, véhicules actifs uniquement |
| Disponibilité | GET | `/api/availability` | Public, dates validées |
| Création de demande | POST | `/api/reservations` | Public, validation et recalcul serveur |
| Paiement simulé | POST | `/api/payments/demo` | Jeton public de réservation requis |
| Justificatif | GET | `/api/reservations/receipt` | Identifiant et jeton public requis |
| Contenu éditorial | GET/PUT | `/api/gestion/content` | Propriétaire uniquement |
| Historique éditorial | GET/POST | `/api/gestion/content/history` | Propriétaire uniquement |
| Médias | POST/GET | `/api/gestion/media` | Écriture propriétaire, lecture publique ciblée |

## Sources de vérité

### Création d’une réservation par le personnel

`GET /api/gestion/reservations` charge les véhicules actifs, clients non bloqués et réglages du formulaire (personnel actif uniquement).
`POST /api/gestion/reservations` avec `preview: true` valide les coordonnées et dates et recalcule le prix côté serveur. Sans `preview`, un récapitulatif inchangé est exigé avant création.
Le formulaire `/gestion/reservations` gère les réservations téléphone/agence, nouveau client ou client existant, options et lieux, dates en heure de Casablanca (3 à 90 jours), demande ou confirmation avec paiement ultérieur. Il ne déclare aucun paiement reçu.
La migration `20261002170000_create_staff_reservation.sql` doit être appliquée avant l’enregistrement. Le RPC réservé au serveur vérifie de nouveau le compte actif, le tarif et la disponibilité dans une transaction. Une clé persistante évite les doublons lors des retries; une demande ne conserve pas de blocage véhicule, une confirmation bloque les dates. La création écrit un événement `STAFF_CREATE` avec acteur et état du dossier, sans jetons d’accès au reçu/paiement.
Limites de cette première étape : paiement en ligne non collecté depuis ce formulaire; modification/prolongation, remise/retour, annulation enrichie et écran d’historique seront traités séparément. Les clients existants proposés sont limités aux 1000 premiers; la recherche paginée sera intégrée au travail sur Clients.

Les listes clients et équipe utilisent également Supabase, sans dépendance à l’ancienne API `ADMIN_*`. Les clients incluent le nombre de réservations visibles via les politiques RLS. La liste équipe est réservée au propriétaire; ses adresses de connexion sont récupérées côté serveur dans Supabase Auth après vérification du rôle. Le propriétaire peut inviter un réceptionniste, suspendre ou réactiver un compte et créer un lien de récupération sécurisé. Les migrations additionnelles du cycle de vie du personnel doivent déjà être appliquées avant d’utiliser ces fonctions.

Supabase est la source de vérité des véhicules opérationnels, tarifs journaliers, cautions, disponibilités, clients, réservations et paiements. Le contenu éditorial fournit les coordonnées de l’agence, les textes, lieux, options, réductions, avis et médias. Pour un véhicule portant le même `slug`, ses photos, descriptions et conditions éditoriales peuvent enrichir les données opérationnelles; son tarif et sa caution restent ceux de Supabase.

Lors d’une demande, le serveur recharge ces deux sources, contrôle les dates et la disponibilité, puis recalcule le tarif, la réduction, les options, les frais et l’avance. Les montants envoyés par le navigateur ne sont jamais acceptés comme source de vérité.

## Migrations

Les migrations existantes ont déjà été appliquées au projet Supabase d’origine. Ne pas les modifier, les réordonner ni les écraser. Toute évolution du schéma doit être ajoutée dans une nouvelle migration horodatée. Les types générés se trouvent dans `types/database.types.ts`.

## Limites avant production

### Règle de remise complétée le 3 octobre 2026

Une confirmation peut précéder le règlement intégral. En revanche, la transition vers `in_progress` exige simultanément le règlement intégral de la location **et** la réception intégrale vérifiée de la franchise assurance. Le solde de location est recalculé en base à partir des paiements terminés, déduction faite des remboursements terminés; virements en attente, paiements échoués et franchise assurance ne soldent pas la location. Le contrôle utilise le verrou transactionnel du dossier et s’applique aussi aux mises à jour côté serveur. Un refus ne modifie pas le statut.

Cette règle est ajoutée par `20261003090000_require_full_rental_payment_before_handover.sql`, sans modifier les migrations déjà appliquées. Les locations déjà en cours ne sont pas rétroactivement bloquées. Aucun contournement propriétaire/réceptionniste n’est ajouté.

`20261003090500_audit_vehicle_handover.sql` ajoute un événement sécurisé `HANDOVER` à chaque passage réussi en location : acteur, statuts avant/après, total et payé de location, franchise convenue et détenue. Aucun jeton public n’est inclus. Une tentative refusée ne crée pas de faux événement de remise. L’interface globale de consultation de l’historique propriétaire reste une étape distincte.

### Franchise assurance (évolution du 2 octobre 2026)

Le propriétaire fixe un montant positif par véhicule dans Véhicules (`security_deposit`, libellé « Franchise assurance »). La réservation conserve le montant convenu dans `franchise_assurance_amount`; une modification ultérieure du véhicule ne change pas ce dossier. La durée ne détermine pas ce montant.

`GET /api/gestion/franchise-assurance?reservation=UUID` expose les fonds requis, reçus, en attente, détenus, restitués et retenus. Le propriétaire reçoit aussi l’historique sécurisé avec acteur et motif. `POST` gère réception, vérification/refus bancaire, restitution et demandes/décisions de retenue. Le RPC `manage_franchise_assurance` verrouille le dossier, vérifie le personnel actif et les fonds, et utilise une clé persistante pour les retries. Écriture directe des tables interdite au personnel.

Les espèces et transactions terminal réellement acceptées sont reçues; un virement annoncé reste en attente. La remise (statut `in_progress`) est bloquée en base jusqu’à réception intégrale vérifiée. Une réservation peut être créée ou confirmée auparavant. Ces mouvements n’entrent jamais dans le solde de location.

Après clôture ou annulation, le réceptionniste restitue l’intégralité du reste détenu. Un virement de restitution doit déjà être effectué et référencé, pas simplement annoncé. Toute retenue exige motif et référence/lien des preuves, puis une décision du propriétaire. Les virements et décisions en attente bloquent la restitution. Les justificatifs PDF des mouvements réalisés se téléchargent avec `?reservation=UUID&guarantee=UUID` (personnel actif seulement), avec les montants figés à cette date et l’heure de Casablanca.

Appliquer uniquement la nouvelle migration `20261002220000_franchise_assurance_workflow.sql` après vérification du dry-run. Les dossiers existants reprennent leur montant historique (snapshot, sinon véhicule), sans inventer de réception d’argent. Les anciennes locations déjà en cours ne sont pas réécrites. Un ancien dossier à montant zéro reste bloqué pour une nouvelle remise et nécessite une régularisation explicite, pas une modification silencieuse de l’historique. Aucun fichier de migration déjà appliqué n’a été modifié. Les références de preuves sont conservées, mais aucun stockage de pièces jointes n’est ajouté ici.

`/api/payments/demo` simule un prestataire et ne collecte aucune donnée bancaire. Avant publication commerciale, il faut intégrer un prestataire compatible avec le Maroc, valider ses notifications signées côté serveur, tester les remboursements et ajouter les documents et contrats prévus. Les pages légales et durées de conservation doivent également être validées par l’agence.

## Corrections et remboursements de location

La migration additive `20261003170000_payment_adjustment_workflow.sql` crée `payment_adjustments` et `manage_payment_adjustment(jsonb)`. Un réceptionniste ou propriétaire peut demander une correction comptable ou un remboursement réellement exécuté, avec montant, motif et référence de preuve. Un virement/terminal remboursé exige sa référence. Les paiements en ligne restent bloqués : ils devront être remboursés par le futur prestataire et sa notification signée.

Seul le propriétaire peut approuver ou refuser. L’approbation exige une confirmation explicite et crée un nouveau paiement terminé de direction `refund`; le paiement d’origine n’est ni modifié ni supprimé. Montants approuvés et demandes en attente ne peuvent jamais dépasser le paiement source, le net payé ne peut pas devenir négatif, les retries sont idempotents, et la décision est auditée. `GET/POST /api/gestion/payment-adjustments` expose ce circuit aux comptes actifs avec décision 403 pour le réceptionniste.

## Historique sécurisé du propriétaire

`GET /api/gestion/history` est une lecture seule réservée au rôle propriétaire. Filtres optionnels : `reference` (référence BTM complète), `category` (`reservations`, `payments`, `guarantee_entries`, `guarantee_deductions`), `actor`, `from`, `to` et curseur `cursor`. Les dates sont des jours Casablanca; la fin est inclusive. La réponse contient au maximum 50 événements, puis `nextCursor`.

L’API projette une liste autorisée de champs métier lisibles. Les snapshots bruts, jetons publics, clés de checkout, requêtes idempotentes, snapshots de reçus et éléments de signature ne sont jamais renvoyés. Les références de dossier sont résolues côté serveur avec la session du propriétaire et les politiques RLS; aucune clé de service n’est utilisée. L’écran `/gestion/historique` est absent du menu réceptionniste et l’API renvoie également 403 si elle est appelée directement.

## Affichage des dates de réservation

`GET /api/gestion/data/reservations` conserve startAt/endAt et ajoute startLabel/endLabel (fr-MA, Africa/Casablanca) et startDay/endDay (YYYY-MM-DD Casablanca). Les vues affichent les libellés serveur; le planning regroupe les mouvements par ces jours, pas par le fuseau du navigateur.

`GET/POST /api/reservations/contract` transmet dateLabels séparément du contrat. Le hash porte toujours sur le contrat original, non sur ces libellés d'affichage. Aucune date en base ni archive signée n'est réécrite.

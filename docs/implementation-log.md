# Journal d’implémentation — BTM Location

Ce document suit les principales modifications techniques, les décisions prises et les validations effectuées.

## 2 octobre 2026 — Encaissements de location, première étape

- Permission convenue : réceptionniste autonome pour les encaissements réels et vérifications bancaires; paiement en ligne validé uniquement côté serveur; aucune suppression/réécriture. Cautions séparées et demandes de correction/remboursement avec approbation propriétaire restent à implémenter, pas à saisir comme des locations.
- Nouvelle page Paiements : dossier/solde/en attente, espèces, terminal accepté, virement à vérifier, référence obligatoire hors espèces, note et confirmation explicite. Tentative conservée dans la session du navigateur avant envoi; reprise après interruption avec la même clé.
- Nouvelle API `/api/gestion/payments` et migration additive `20261002210000_staff_payment_collections.sql` : RPC authentifiés, contrôle du profil actif verrouillé, idempotence persistée, verrou du dossier, limite du solde moins les encaissements en attente, référence bancaire/terminal unique sur les nouvelles transactions actives. Ancien RPC retiré aux utilisateurs authentifiés; ancienne route POST redirigée vers la validation sécurisée.
- Virement annoncé : montant non ajouté au payé; confirmation/refus par réceptionniste après vérification bancaire, motif obligatoire conservé dans l’audit. Paiements en ligne et espèces ne peuvent pas être transformés via cette action.
- Détails : acteur, date Casablanca, référence, note, date d’encaissement. Propriétaire : historique sécurisé lisible avec valeurs avant/après et motif; réceptionniste refusé à cet endpoint. Audit existant en base conservé.
- Contrôle visuel a révélé un décalage d’une heure entre les données de fuseau Chrome et Node pour Casablanca; dates d’encaissement/audit désormais formatées par le serveur et affichées telles quelles dans Paiements. PDF utilise aussi le serveur. Les autres écrans utilisant le fuseau du navigateur doivent être revus séparément.
- Reçu PDF authentifié pour une transaction précise, sans exposer le token public du dossier. Nouveaux encaissements : snapshot au moment de la réception, montants figés et intitulés datés; anciens encaissements sans snapshot affichent les montants actuels. Simulation explicitement signalée dans le PDF. Générateur/fonts existants réutilisés; limites Unicode/bidi antérieures non résolues par cette étape.
- `20261002200000` appliquée à la base partagée par le propriétaire, sortie confirmée dans le chat; véhicule en lecture seule validé manuellement. Préavis de remplacement traité manuellement, remplacement distinct futur.
- Tests uniquement locaux : aucune réservation partagée modifiée, aucun push de migration à distance, aucun commit/push Git. Migration d’encaissements à vérifier en dry-run avant application par le propriétaire.
- Validation : 22 tests applicatifs, 78 contrôles SQL et 10 tests Auth/API/navigateur réussis; reçus et écrans réceptionniste/propriétaire inspectés visuellement. Build/TypeScript réussis. Paiements simultanés, références dupliquées, reprise, permissions d’audit et téléchargement PDF authentifié testés.
- À compléter : cautions, approbations de remboursement/correction, pagination avancée de l’historique (actuellement 1 000 lignes maximum), stockage/archives de documents communs aux installations. Ne pas déclarer l’ensemble Paiements terminé.

## 2 octobre 2026 — Édition ordinaire sans remplacement de véhicule

- Décision corrigée avec le propriétaire : un remplacement n’est pas une modification ordinaire; il nécessite un workflow séparé avec accord du client, motif, disponibilité, impact financier et documents, puis inspections si la location a commencé. Ce workflow n’est pas encore implémenté.
- Véhicule désormais en lecture seule dans l’éditeur; dates, lieux, adresse/vol et options restent modifiables avant départ. Tarif journalier réservé conservé; aucune substitution automatique en cas d’indisponibilité.
- API refuse le changement de véhicule au récapitulatif comme à la sauvegarde. Migration additive `20261002200000_lock_vehicle_on_reservation_edits.sql` bloque aussi la substitution côté base; `20261002190000` déjà appliquée par le propriétaire reste inchangée.
- Tests manuels précédents : prolongation du dossier `BTM-C9ECC7F54F` de 5 à 6 jours (1 600 → 1 920 DH), ajout/persistance du siège enfant (2 160 DH), statut Demande et payé 0 DH conservés.
- L’historique global en lecture seule est disponible dans `/gestion/historique` avec acteur, date, motif et valeurs avant/après.
- Nouvelle migration non appliquée à distance par l’assistant. Aucun commit/push dans cette étape.
- Validation : build de production, TypeScript, 20 tests applicatifs, 58 contrôles SQL et 10 tests Auth/API/navigateur réussis; API falsifiée refusée et véhicule en lecture seule vérifié dans le navigateur.

## 2 octobre 2026 — Modification des réservations avant départ

- Accord : demandes/confirmations avant départ, dates/véhicule/lieux/options, motif obligatoire, récapitulatif avant/après et disponibilité recontrôlée; personnel autonome et actions tracées.
- Ajout de « Modifier la réservation » dans Ouvrir, formulaire séparé en heure de Casablanca, contrôle de durée et disponibilité excluant uniquement le dossier authentifié.
- Prix recalculé par le serveur : tarif verrouillé du même véhicule conservé, nouveau véhicule au tarif courant; encaissements, client, statut et mode de paiement conservés. Réduction sous le montant payé explicitement bloquée : remboursement séparé nécessaire.
- Nouvelle migration additive `20261002190000_amend_staff_reservations.sql` : snapshots et audit, RPC sécurisé/idempotent, protection contre éditions simultanées, nouveaux paiements et holds concurrents. Appliquée d’abord à la base locale de test puis à la base partagée par le propriétaire (sortie confirmée dans le chat).
- Contrats : préparation verrouillée côté Postgres; contrat préparé/signé bloque l’édition ordinaire. Avenants non implémentés. Les archives CMS historiques de toutes les installations doivent être synchronisées avant déploiement commun; stockage local distinct sur deux machines reste une limite existante.
- Validation locale : build de production et TypeScript réussis; 19 tests applicatifs, 55 contrôles SQL, suite signatures et 10 tests Auth/API/navigateur incluant l’éditeur réussis. Validation manuelle et application distante de la nouvelle migration encore à effectuer. Rien commité/poussé dans cette étape.

## 2 octobre 2026 — Durée invalide distincte de l’indisponibilité

- Retour manuel : confirmation rend le véhicule indisponible pour les dates chevauchantes, annulation le rend de nouveau sélectionnable.
- Formulaire personnel : message explicite pour moins de 3 jours complets, ordre de dates incorrect, départ passé et durée dépassant 90 jours; aucun appel de disponibilité pour une période invalide.
- Les véhicules restent sélectionnables sans mention « Indisponible » tant que la disponibilité n’est pas vérifiée; seul un résultat de disponibilité valide désactive un véhicule. Récapitulatif/création bloqués tant que la période et la disponibilité ne sont pas valides.
- Validation : 17 tests applicatifs, TypeScript et 10 tests locaux Auth/API/navigateur réussis; le test navigateur vérifie le message minimum, l’absence de faux statut indisponible et le déblocage après correction des dates. Aucune modification de la base distante.
- Validation manuelle par Omar : création impayée, confirmation bloquant les dates chevauchantes, annulation libérant le véhicule, correction des heures et message minimum de 3 jours confirmés. Cette validation couvre le parcours de base, pas l’ensemble des fonctionnalités futures de réservation.

## 2 octobre 2026 — Affichage des heures de gestion en heure de Casablanca

- Test manuel par Omar : création de `BTM-872699D109` comme demande impayée, total 1 920 DH, payé 0 DH, solde 1 920 DH.
- Anomalie reproduite : le formatteur de gestion utilisait le fuseau de l’appareil (Paris : 18:08) au lieu de Casablanca (17:08 saisi).
- Correction du formatteur partagé `dateTime` avec `Africa/Casablanca` pour réservations, tableau de bord, planning, paiements et invitations. Aucun changement de date stockée ni migration nécessaire.
- Test de régression couvrant Paris, New York et UTC, y compris le changement de jour autour de minuit; contrôle visuel par Omar encore attendu après actualisation.

## 2 octobre 2026 — Intégration du travail du collègue sans perte des réservations

- Mise à jour vers `fdeecd4` (signatures et contrats), en conservant le formulaire et l’API de création de réservation du personnel.
- Sauvegarde récupérable avant intégration : stash « Preserve staff reservations before fdeecd4 integration » et branche locale `backup/staff-reservations-20261002`; inclut les nouveaux fichiers non suivis.
- Conflit limité aux imports de `components/admin-views.tsx` : conservation de `ContractLink` et `AdminReservationCreate`.
- Réinstallation des dépendances réussie après l’échec de `npm ci`; 15 tests applicatifs et suite signatures réussis sur la version combinée.
- Le propriétaire a appliqué `20261002170000_create_staff_reservation.sql` à distance; aucune migration appliquée par l’assistant durant cette intégration.
- Test manuel de création par Omar encore à effectuer. Travail de réservation non commité/non poussé; aucune fusion vers develop.

## 2 octobre 2026 — Création de réservation téléphone/agence (étape isolée)

- Décision : le réceptionniste travaille sans approbation systématique du propriétaire; les contrôles sont serveur et les actions sensibles sont enregistrées.
- Ajout d’un formulaire dans Réservations : nouveau client ou client existant, origine téléphone/agence, dates et lieux, véhicule disponible, options, acompte/totalité et note interne.
- Récapitulatif calculé côté serveur et invalidé à chaque modification; tarifs Supabase et options/frais/réductions éditoriaux.
- Dates explicitement converties en heure de Casablanca, minimum 3 jours complets et maximum 90 jours; heures ambiguës/inexistantes rejetées.
- Création comme demande (sans blocage) ou confirmation impayée (dates bloquées); aucun paiement créé implicitement.
- Nouvelle migration additive `20261002170000_create_staff_reservation.sql` : transaction atomique, contrôle du personnel actif et du tarif courant, verrouillage disponibilité, clé de retry et événement d’audit `STAFF_CREATE`.
- L’authentification/publicité du site et les migrations déjà appliquées ne sont pas modifiées. Les améliorations PDF du collègue jusqu’à `1bfdae1` sont conservées.
- Aucune migration distante appliquée automatiquement. Modification/prolongation, remise/retour, annulation enrichie, paiement en ligne depuis la gestion et écran d’historique sont hors de cette étape.
- Validation locale : build de production et TypeScript réussis; 13 contrats applicatifs, 48 contrôles SQL et 10 tests Auth/API/navigateur réussis. Les tests de création couvrent la double soumission concurrente, le tarif falsifié, le conflit de disponibilité et de hold, le client existant, l’audit unique, l’absence de paiement implicite et l’invalidation du récapitulatif après modification.

## 27 septembre 2026 — Fondation Supabase

### Réalisé

- Installation de Supabase JS, Supabase SSR et Supabase CLI.
- Création des clients Supabase navigateur et serveur.
- Création des migrations SQL initiales.
- Création des tables :
  - profiles
  - vehicles
  - customers
  - reservations
  - payments
  - customer_notes
  - vehicle_blocks
  - audit_logs
- Ajout des politiques RLS pour le propriétaire et la réception.
- Ajout de la protection contre les réservations confirmées qui se chevauchent.
- Génération des types TypeScript de la base.
- Création de l’authentification initiale sous `/agency`.

### Validation

- Migrations appliquées au projet Supabase distant.
- Connexion propriétaire testée.
- Déconnexion et protection de route testées.
- Build Next.js validé.

## 29 septembre 2026 — Intégration frontend

### Réalisé

- Fusion de la branche frontend avec la fondation Supabase.
- Conservation du site public et de l’interface `/gestion`.
- Résolution du conflit `.gitignore`.
- Vérification de l’intégration npm.
- Connexion de `/gestion/connexion` à Supabase.
- Remplacement de l’ancien cookie de session par la session Supabase.
- Connexion de la déconnexion à Supabase.
- Ajout de `/gestion` et `/api/gestion` au Proxy Supabase.

### Validation

- Connexion depuis `/gestion/connexion` réussie.
- Nom et rôle du propriétaire chargés depuis `profiles`.
- Déconnexion réussie.
- Build et TypeScript validés.

## 29 septembre 2026 — Lecture des véhicules

### Réalisé

- Connexion de `GET /api/gestion/data/vehicles` à Supabase.
- Lecture sécurisée des véhicules.
- Calcul du statut affiché :
  - Disponible
  - Réservé
  - Loué
  - Maintenance
  - Inactif
- Conservation temporaire de l’ancien adaptateur pour les modules non migrés.

### Validation

- Endpoint authentifié accessible.
- Réponse Supabase reçue : `[]`.
- État vide correctement affiché dans `/gestion/vehicules`.
- TypeScript, build et vérification Git réussis.

### État actuel

La connexion fonctionne, mais la table `vehicles` ne contient encore aucun véhicule.

## 29 septembre 2026 — Migration de la flotte de démonstration

### Réalisé

- Extension de la table `vehicles` avec les informations nécessaires au catalogue.
- Ajout du slug, nombre de portes, bagages et climatisation.
- Ajout de la caution, du kilométrage inclus et du tarif kilométrique supplémentaire.
- Ajout des descriptions et conditions multilingues.
- Ajout d’un ordre d’affichage et du marqueur `is_demo`.
- Migration des huit véhicules présents dans le frontend vers Supabase.
- Ajout d’immatriculations temporaires `DEMO-001` à `DEMO-008`.
- Régénération des types TypeScript.

### Validation

- Migration appliquée avec succès au projet Supabase distant.
- Huit véhicules chargés depuis l’API authentifiée.
- Huit véhicules affichés dans `/gestion/vehicules`.
- Tarifs et statuts correctement affichés.
- TypeScript et build de production validés.

### À finaliser

- Remplacer les immatriculations temporaires.
- Faire valider les véhicules et tarifs par le propriétaire.
- Connecter la modification des tarifs et états.
- Connecter le catalogue public à Supabase.

## 29 septembre 2026 — Modification opérationnelle des véhicules

### Réalisé

- Connexion de `PATCH /api/gestion/data/vehicles/:id` à Supabase.
- Vérification de la session Supabase avant modification.
- Restriction de la modification au rôle propriétaire actif.
- Validation du tarif journalier.
- Conversion des états affichés vers les états enregistrés en base.
- Enregistrement de l’utilisateur ayant effectué la modification.

### Validation

- Modification du tarif de Dacia Logan de 320 DH à 321 DH.
- Persistance du nouveau tarif après actualisation.
- Restauration réussie du tarif à 320 DH.
- Passage du véhicule en maintenance validé.
- Persistance du statut après actualisation.
- Retour du véhicule à l’état disponible validé.

## 1 octobre 2026 — Intégration du contenu éditorial

### Réalisé

- Fusion du contenu éditorial avec la branche Supabase durcie `d1cba1c` sur une branche dédiée.
- Conservation de Supabase comme source de vérité des comptes, véhicules opérationnels, réservations et paiements.
- Conservation de l’éditeur pour les coordonnées, textes, lieux, options, réductions, avis et médias.
- Enrichissement des véhicules Supabase par les photos, descriptions et conditions éditoriales portant le même `slug`.
- Recalcul serveur des réductions, options et frais à partir du contenu publié.
- Remplacement de l’authentification CMS locale par le compte propriétaire Supabase.
- Ajout des variables Supabase manquantes et mise à jour de la documentation.

### Contraintes respectées

- Aucune migration Supabase existante n’a été modifiée.
- La branche `develop` n’a pas été modifiée.

## 2026-10-02 — Modèle de contrat BTM DRIVE

- Recto vierge et conditions au verso conservés depuis les images fournies, avec remplissage PDF des données de réservation et du formulaire propriétaire.
- Dans une fiche de réservation : « Contrat et signature du client » → « Préparer le contrat BTM DRIVE ». Conducteurs, pièces remises, règlements, kilométrage, carburant, observations et franchise assurance peuvent être renseignés avant signature.
- La franchise assurance est un montant distinct, saisi explicitement ; l’ancienne caution n’est pas réutilisée automatiquement.
- Un véhicule extérieur est identifié par marque/modèle, immatriculation, agence partenaire et référence d’autorisation. Le contrat client reste celui de BTM DRIVE ; la réservation de base conserve son véhicule opérationnel. Les données du véhicule réellement remis sont conservées dans le contrat.
- Les informations complémentaires et la clause partenaire figurent dans une annexe. Les anciens exemplaires signés conservent leur modèle historique.
- Les modifications invalident les brouillons ; les contrats signés refusent toute modification. Contrôle d’origine et accès propriétaire appliqués à l’enregistrement.
- Vérification : TypeScript sans erreur, 17 tests unitaires et tests d’intégration des signatures/contrats partenaires réussis ; recto, verso et annexe rendus et contrôlés visuellement.

## 2026-10-02 — Modules d’exploitation de l’agence

- Ajout des états des lieux départ/retour avec photos privées, signature, frais et gel des documents validés.
- Ajout des entretiens/échéances et intégration des immobilisations au calendrier Supabase existant.
- Ajout des dépenses, suivi partenaires, accidents/amendes, documents clients privés et règlements des frais de retour.
- Ajout des alertes quotidiennes, rapports de rentabilité, factures numérotées avec mentions configurables et exports CSV.
- Les calculs de recettes excluent les paiements simulés ; les écritures de frais complémentaires concurrentes et les affectations partenaires sont contrôlées dans des transactions.
- La signature du contrat exige identité, numéro de permis, validité du permis et montant de franchise assurance. Les contrats déjà signés sont conservés.
- Détails, accès, stockage, limites et migration : `docs/operations.md`.
- Migration Supabase de protection des immobilisations préparée ; application distante non exécutée (projet non lié au CLI).

Validation effectuée pour cette version : compilation de production Next.js réussie, TypeScript sans erreur, 17 tests unitaires réussis, suites d’intégration signatures/opérations réussies et contrôle Chrome des huit modules sur ordinateur/mobile. Le rendu imprimable de la facture a été contrôlé visuellement après correction des styles d’impression hérités.

## 2026-10-03 — Contrat BTM DRIVE et partenaire interne

- Les nouveaux contrats affichent le véhicule réellement remis sous BTM DRIVE sans ajouter de clause partenaire.
- Nom, contact et autorisation partenaire restent dans la préparation propriétaire et sont exclus du snapshot client et des champs PDF.
- Les anciens brouillons sont renouvelés ; les archives signées restent immuables. La signature vérifie toujours la version complète des données internes pour empêcher une modification concurrente.
- Validation : TypeScript et suite d’intégration signatures réussis, incluant confidentialité des champs partenaires et conservation de la préparation interne.
- Compilation de production réussie avec Webpack/WebAssembly (module natif bloqué par Windows) ; serveur local redémarré et page de connexion vérifiée.

## 2 octobre 2026 — Franchise assurance, circuit indépendant

- Montant positif défini par le propriétaire dans Véhicules, sans règle de durée; réutilisation de `security_deposit`, libellé « Franchise assurance ».
- Montant convenu figé dans chaque réservation. Les nouvelles préparations de contrat utilisent ce montant, pas une nouvelle valeur du véhicule.
- Panneau dédié dans le dossier réservation et la page Paiements; aucun mélange avec les encaissements/solde de location.
- Réception espèces/terminal ou virement annoncé puis vérifié/refusé par le personnel actif; retries persistants et verrouillage transactionnel.
- Blocage en base de la remise (`in_progress`) sans réception intégrale vérifiée. Création et confirmation restent possibles auparavant.
- Restitution du reste détenu après clôture/annulation; retenue documentée demandée par le personnel et approuvée/refusée uniquement par le propriétaire; audit acteur/motif.
- Justificatifs PDF dédiés, authentifiés, avec montants figés et heure Casablanca. Mise à jour des libellés français.
- Validation : 24 tests applicatifs, 109 vérifications SQL locales, 11 tests Auth/HTTP/navigateur, TypeScript et build production réussis. Capture du panneau et rendu PDF vérifiés visuellement (fixtures TEST locales).
- Nouvelle migration `20261002220000_franchise_assurance_workflow.sql` appliquée uniquement à la base locale de test. Aucune application distante, aucun commit/push ni changement de réservation réelle dans cette étape. Les migrations déjà appliquées restent inchangées.
- À tester après application distante par le propriétaire : montant par voiture, réception partielle/virement, remise bloquée puis permise, restitution et décision propriétaire. Les anciens dossiers à montant zéro nécessitent une régularisation explicite; aucune fausse réception n’a été créée au backfill.
- Restent distincts : stockage de pièces jointes (les références textuelles sont conservées), remplacement de véhicule et avenants de contrat.

## 3 octobre 2026 — Paiement intégral avant remise du véhicule

- Décision de l’agence : confirmation possible avant règlement intégral, mais remise interdite tant que location et franchise assurance ne sont pas intégralement reçues et vérifiées.
- Nouvelle migration `20261003090000_require_full_rental_payment_before_handover.sql` : garde transactionnelle en base, paiements terminés nets des remboursements, exclusion des virements en attente/échecs et des fonds de franchise assurance.
- Nouvelle migration distincte `20261003090500_audit_vehicle_handover.sql` : événement `HANDOVER` avec acteur, statuts et montants vérifiés; aucun jeton public. Une tentative bloquée ne change pas le statut et ne crée pas de faux événement.
- Message de refus clair dans l’API et rappel de la règle dans le dossier réservation.
- Tests : 24 tests applicatifs, 122 vérifications SQL et 11 tests Auth/HTTP/navigateur locaux réussis; contrôle TypeScript et build production réussis. Cas couverts : confirmation sans paiement, location partiellement payée, virement non vérifié, remboursement réduisant le net, refus inchangé, remise autonome après paiement des deux montants, audit sans jeton.
- Ports Windows habituels réservés : ports alternatifs utilisés uniquement pendant les tests; `supabase/config.toml` restauré à l’identique, base locale de test arrêtée en conservant ses données.
- Aucune migration appliquée à distance, aucun changement de réservation réelle, aucun commit/push dans cette étape. Les migrations déjà appliquées (dont `20261002220000_franchise_assurance_workflow.sql`) restent inchangées. Les deux nouvelles migrations doivent être vérifiées en dry-run avant application distante par l’utilisateur.

## 3 octobre 2026 — Historique sécurisé du propriétaire

- Nouvel écran `/gestion/historique`, visible uniquement par le propriétaire : filtres dossier/type/auteur/période, pagination stable par curseur, motif, auteur, heure Casablanca et détail avant/après.
- Réservations et remises, paiements de location, mouvements de franchise assurance et demandes de retenue sont réunis sans réécrire ni supprimer l’audit existant. Les événements automatiques restent visibles et identifiables.
- Défense en profondeur : contrôle propriétaire dans l’API, RLS existante, lecture avec session utilisateur, projection explicite des seuls champs métier. Aucun snapshot brut, jeton public, clé de checkout, requête interne, reçu archivé ou document signé n’est exposé.
- Aucune migration : l’écran utilise `audit_logs` et sa politique propriétaire déjà déployées.
- Validation locale : 28 tests applicatifs et 11 tests Auth/API/navigateur réussis, incluant accès propriétaire, refus réceptionniste, menu masqué, filtres/détails et absence de secrets dans la réponse. TypeScript et build production réussis.

## 3 octobre 2026 — Corrections et remboursements de location

- Migration additive `20261003170000_payment_adjustment_workflow.sql` : demandes immuables et idempotentes, lecture équipe active, aucune écriture directe, décision propriétaire obligatoire.
- Deux traitements explicites : correction comptable sans sortie d’argent, ou remboursement réellement exécuté avec mode et référence. Les remboursements en ligne sont refusés tant qu’un prestataire réel n’est pas intégré.
- Une approbation ajoute une écriture `refund` terminée et reliée à la demande; le paiement source reste inchangé. Verrou dossier puis paiement, montant disponible réservé par les demandes en attente, net payé jamais négatif et retry sans doublon.
- Interface Paiements : formulaire documenté, file des demandes, décision propriétaire avec confirmation, acteurs/motifs/heures Casablanca et résultat visible dans l’historique sécurisé. Libellé de restitution de franchise corrigé en « Effectuée » dans l’audit.
- Validation locale : 30 tests applicatifs, 150 assertions transactionnelles SQL et 11 tests Auth/API/navigateur réussis. Test réel du navigateur : demande réceptionniste, refus API de sa décision, approbation propriétaire, paiement original intact et une seule écriture corrective.
- La migration a été appliquée uniquement à la base locale de test. Aucun push distant, aucun commit et aucune modification d’une migration déjà appliquée.

## 3 octobre 2026 — Affichage des heures Casablanca

- API réservations : libellés et jours de départ/retour calculés côté serveur avec Africa/Casablanca. Tableau de bord, liste, dossier et mouvements du planning affichent ces valeurs sans recalcul du fuseau dans le navigateur.
- Prévisualisation du contrat : libellés transmis séparément du document signé; aucun changement de snapshot, hash, signature, PDF archivé ou date enregistrée.
- Vérifications : 26 tests applicatifs, test navigateur isolé simulant les anciennes règles Maroc (UTC au lieu de UTC+1), TypeScript et build production réussis. Aucun test connecté à la base distante; aucune migration nécessaire.
- Portée : affichage des dates enregistrées. Conversion des nouvelles saisies datetime-local et choix initial du jour du planning restent des mécanismes distincts, non modifiés dans cette étape.

## 2026-10-03 — Fusion avec le travail partagé

- Fusion du commit partagé dd2c7d8 avec les contrats BTM DRIVE sans divulgation des informations partenaires.
- Résolution du conflit du contrat : conservation du verrou Supabase des réservations, de la franchise figée et de la projection privée/publique des données partenaires.
- Conservation des deux historiques de modifications.
- Vérification : 30 tests unitaires, intégrations signatures/opérations et TypeScript réussis. Tests Supabase locaux non exécutés : Docker indisponible ; migrations distantes non appliquées pendant la fusion.

## 2026-10-03 — Affectation transactionnelle des voitures partenaires

- Ajout de l’affectation propriétaire avant préparation du contrat, avec occupation réelle du parc distincte du véhicule historique.
- Périodes externes protégées par immatriculation normalisée, verrouillage et exclusion SQL ; retour au véhicule initial seulement si disponible.
- Snapshot public du véhicule effectif pour contrats, listes et constats ; données fournisseur conservées privées.
- Détection de versions et reprise idempotente, identité fournisseur figée, coûts modifiables.
- Migration additive préparée, non appliquée à Supabase distant. Validation réussie : 32 tests unitaires, intégrations CMS/API partenaire, PostgreSQL isolé avec toutes les migrations, signatures et opérations, interface Chrome ordinateur/mobile, TypeScript et build de production. Le navigateur utilise des données simulées ; aucune écriture distante effectuée.

## 2026-10-04 — Statut du parc après remplacement partenaire

- La liste administrative calcule les statuts à partir de `fleet_vehicle_id` ; `vehicle_id` conserve le véhicule initial dans l’historique.
- Régression exécutant la vraie route GET sur PostgreSQL isolé : réservé avant affectation, disponible après affectation, réservé après restauration. Le test échoue avec l’ancienne logique.
- Validation : tests PostgreSQL/route administrative, API partenaire et TypeScript réussis. Aucune modification de migration ni écriture distante.

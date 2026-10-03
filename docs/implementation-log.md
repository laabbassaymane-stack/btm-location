# Journal d’implémentation — BTM Location

Ce document suit les principales modifications techniques, les décisions prises et les validations effectuées.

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

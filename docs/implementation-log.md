# Journal d’implémentation — BTM Location

Ce document suit les principales modifications techniques, les décisions prises et les validations effectuées.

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

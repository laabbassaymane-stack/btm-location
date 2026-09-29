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
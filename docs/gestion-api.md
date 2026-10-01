# Raccordement de l’espace de gestion

L’interface privée est disponible sous `/gestion/connexion`. Le module de contenu public et la connexion propriétaire fonctionnent avec la base configurée dans `DATABASE_URL` (SQLite en local). Le projet ne contient pas encore le backend **opérationnel** des réservations, clients et paiements, et n’a reçu ni URL ni contrat pour cette API. Les chemins `ADMIN_*` dans `.env.example` sont des conventions provisoires. Adapter `lib/admin-backend.ts` et, si nécessaire, `lib/admin-client.ts` aux réponses réelles avant de mettre ces opérations en production.

Un serveur de test local se trouve dans `tmp/admin-mock.mjs`, avec deux comptes fictifs. Il sert seulement à vérifier l’interface et les autorisations du proxy ; il n’est pas un backend de production. Le contrôle automatisé `tmp/admin-smoke.mjs` vérifie la connexion, les lectures, les modifications autorisées, les refus d’accès et la validation des données. Pour l’exécuter, lancer le mock sur le port 4311, puis Next.js sur le port 3100 avec `ADMIN_API_BASE_URL=http://127.0.0.1:4311/api`, et enfin `node tmp/admin-smoke.mjs`. Retirer cette URL de `.env.local` après l’essai.

## Configuration

Créer `.env.local` à partir de `.env.example` et renseigner `ADMIN_API_BASE_URL` avec l’URL du backend accessible depuis le serveur Next.js. Redémarrer Next.js après modification. Cette variable ne doit jamais être préfixée par `NEXT_PUBLIC_`.

## Contrat actuellement attendu

| Opération | Méthode | Chemin par défaut | Utilisateurs |
| --- | --- | --- | --- |
| Connexion | POST | `/auth/login` | Propriétaire et réceptionniste |
| Session courante | GET | `/auth/me` | Propriétaire et réceptionniste |
| Déconnexion | POST | `/auth/logout` | Propriétaire et réceptionniste |
| Réservations | GET | `/reservations` | Les deux rôles |
| Changer statut/note | PATCH | `/reservations/:id` | Les deux rôles, règles vérifiées par le backend |
| Véhicules | GET | `/vehicles` | Les deux rôles |
| Changer tarif/état | PATCH | `/vehicles/:id` | Propriétaire seulement |
| Clients | GET | `/clients` | Les deux rôles selon le périmètre autorisé par le backend |
| Paiements | GET | `/payments` | Les deux rôles selon le périmètre autorisé par le backend |
| Paiement manuel | POST | `/payments` | Les deux rôles, validation par le backend |
| Équipe | GET | `/users` | Propriétaire seulement |

La connexion envoie `{ "email": "…", "password": "…" }`. Le backend doit répondre avec `accessToken`, `access_token` ou `token`. `GET /auth/me` doit renvoyer un utilisateur contenant au minimum `id`, `name` ou `fullName`, `email` et `role`. Les rôles reconnus provisoirement sont `owner`/`proprietaire`/`admin` et `receptionist`/`receptionniste`/`reception`. Le jeton reste dans un cookie `HttpOnly`, `SameSite=Lax` ; il n’est pas exposé au JavaScript du navigateur.

Les listes peuvent être des tableaux directs ou des objets avec `items`, `results` ou `data`. **Les champs des éléments doivent encore être alignés sur la réponse réelle**. Les types attendus par les vues sont dans `lib/admin-types.ts` : `StaffReservation`, `StaffVehicle`, `StaffClient`, `StaffPayment`, `StaffAccount`. Un adaptateur dédié peut normaliser les noms de champs du backend sans changer les composants.

## Règles à conserver côté backend

- Vérifier le rôle pour chaque endpoint : masquer un bouton dans le frontend ne protège pas les données.
- Contrôler les conflits et la disponibilité avant toute confirmation ; une demande n’est pas une réservation confirmée.
- Recalculer le tarif, l’avance, les paiements et le solde côté serveur.
- Ne jamais accepter qu’un paiement en ligne soit marqué « validé » par une requête du navigateur. Seule la confirmation du prestataire côté serveur peut le faire.
- Journaliser les changements sensibles et restreindre les données clients selon le rôle.
- Protéger l’API et le site sous HTTPS en production ; limiter la durée des sessions et prévoir la révocation à la déconnexion.

## Informations nécessaires pour terminer l’intégration

Fournir l’URL du backend, sa documentation Swagger/OpenAPI ou son code, un exemple de réponse pour chaque endpoint ci-dessus, les valeurs exactes des rôles et statuts, et la méthode de session (JWT Bearer, cookie, autre). Il faut aussi préciser les endpoints de création/modification des clients, de gestion des comptes et du planning si ces fonctions sont disponibles.

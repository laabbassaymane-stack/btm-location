# Backend et espace de gestion

L’interface privée est disponible sous `/gestion/connexion`. L’intégration principale utilise Supabase Auth, Postgres, les politiques RLS et les fonctions SQL versionnées dans `supabase/migrations/`. L’ancienne configuration `ADMIN_*` reste facultative pour l’adaptateur historique, mais elle ne remplace pas les variables Supabase.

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

`/api/payments/demo` simule un prestataire et ne collecte aucune donnée bancaire. Avant publication commerciale, il faut intégrer un prestataire compatible avec le Maroc, valider ses notifications signées côté serveur, tester les remboursements et ajouter les documents et contrats prévus. Les pages légales et durées de conservation doivent également être validées par l’agence.

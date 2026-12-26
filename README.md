# BTM-CAR — application de location de voitures

## Édition contrats

Après connexion, les comptes Supabase actifs `owner` et `receptionist` ouvrent
directement le formulaire. Les deux comptes peuvent créer, consulter et télécharger
les nouveaux contrats. L’enregistrement conserve le PDF du formulaire BTM DRIVE et
l’identité du membre du personnel qui l’a enregistré. Les anciens contrats signés
restent consultables selon les droits existants.

Le locataire peut signer à l’écran avant l’enregistrement ou sur papier après
impression. Le contrat enregistré est verrouillé et apparaît dans « Contrats
enregistrés », avec le téléchargement et l’ouverture du PDF pour impression.

Chaque contrat enregistré affiche son montant et propose deux actions séparées du contrat :

- **Facture** (propriétaire uniquement, facultative) : facture BTM DRIVE avec H.T, TVA 20 % et
  T.T.C, numérotée à la suite (`FB000014`, `FB000015`…). Le premier numéro est demandé une seule
  fois. Une facture enregistrée est verrouillée ; elle peut être annulée, son numéro est conservé.
- **Prolonger** (propriétaire et réceptionniste) : avenant lié au contrat, suivi d’une copie du
  contrat avec la case Prolongation remplie. Le PDF d’origine n’est jamais modifié. Si le contrat
  est déjà facturé, la prolongation se facture séparément.

Les tables nécessaires sont créées automatiquement à la première utilisation. Le test se lance
avec `node tests/contract-documents.integration.mjs`.

Pour déployer cette édition, conserver le projet Supabase et la base Neon existants.
Renseigner `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` et
`DATABASE_URL` dans l’environnement Vercel. La connexion Neon doit pouvoir créer
la table et les protections de l’archive à la première utilisation. En local,
`npm ci` puis `npm run dev` démarrent l’application. Sans `DATABASE_URL`, un
stockage SQLite local est utilisé. Le test isolé de l’archive se lance avec
`node tests/issued-contract.integration.mjs`.

## Application historique

Les sections suivantes documentent l’application historique. Ses écrans et API
sont désactivés dans cette édition.

Site public responsive et espace de gestion pour l’agence **BTM-CAR** à Casablanca, construits avec **Next.js 16, React 19, TypeScript et Supabase**. Supabase fournit l’authentification du personnel, le catalogue opérationnel, les réservations, la disponibilité, les paiements simulés et les politiques d’accès. Le propriétaire peut également modifier les coordonnées, horaires, lieux, options, réductions, médias, avis et textes publics depuis `/gestion/contenu`. Le paiement reste une démonstration : aucune donnée bancaire ni transaction réelle n’est traitée.

## Démarrer

```bash
npm install
npm run dev
```

Copier `.env.example` vers `.env.local` et renseigner au minimum `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` et `SUPABASE_SECRET_KEY`. Le compte doit exister dans Supabase Auth avec un profil actif de rôle `owner` ou `receptionist`. Sans `DATABASE_URL`, le contenu éditorial utilise SQLite local. Ouvrir `http://localhost:3000`. Pour produire et lancer la version de production :

```bash
npm run build
npm run start
```

## Organisation

| Élément | Fichier |
| --- | --- |
| Valeurs initiales du site public | `lib/site-data.ts` et `lib/site-content.ts` |
| Stockage des modifications éditoriales | `lib/cms-store.ts` et `app/api/gestion/content/` |
| Éditeur du contenu public | `components/site-editor.tsx` et `app/gestion/contenu/` |
| Couleurs, typographie, mise en page et points de rupture | `app/globals.css` (variables `:root`) |
| Traductions français, anglais, arabe | `lib/i18n.ts` |
| Calcul de durée, prix et validations | `lib/rental.ts` |
| Catalogue opérationnel affiché au public | Supabase via `app/api/vehicles/` et `lib/public-vehicle.ts` |
| Réservations, disponibilité et paiement simulé | `app/api/reservations/`, `app/api/availability/`, `app/api/payments/demo/` |
| Photos du catalogue et logo | `public/fleet/` et `public/btm-drive-logo.jpg` |
| Pages publiques | `app/` |
| Composants de pages et parcours client | `components/` |
| Espace propriétaire et réceptionniste | `app/gestion/` et `components/admin-*.tsx` |
| Connexion à Supabase | `lib/supabase/`, `proxy.ts` et `types/database.types.ts` |

## Espace de gestion

Ouvrir `/gestion/connexion`. La connexion utilise Supabase Auth et vérifie le profil actif et son rôle côté serveur. Le propriétaire accède aux opérations et à `/gestion/contenu`; la réceptionniste dispose des droits limités définis par les politiques Supabase. Le propriétaire peut changer son mot de passe depuis l’onglet Sécurité. Les modifications éditoriales sont sauvegardées avec un numéro de version et un historique des vingt dernières versions.

Les véhicules et tarifs opérationnels proviennent de Supabase et restent la source de vérité pour les réservations. Le contenu éditorial pilote les informations d’agence, lieux, options et réductions; le serveur recharge ces valeurs avant de recalculer une demande. Le détail des routes et des rôles se trouve dans [docs/gestion-api.md](docs/gestion-api.md).

### Déploiement sur Vercel

1. Renseigner les trois variables Supabase de `.env.example`. Garder `SUPABASE_SECRET_KEY` exclusivement côté serveur.
2. Appliquer les migrations existantes dans leur ordre sur le projet Supabase cible. Ne pas réécrire une migration déjà appliquée.
3. Connecter une base **Neon Postgres** et renseigner `DATABASE_URL` pour le contenu éditorial; le système de fichiers des fonctions Vercel n’est pas persistant.
4. Connecter un espace **Vercel Blob public** et vérifier `BLOB_READ_WRITE_TOKEN` pour l’envoi de photos.
5. Déployer, tester la connexion des deux rôles, une modification éditoriale, une réservation et les transitions de paiement simulé avant de connecter le domaine.

En local, sans `DATABASE_URL`, les données sont enregistrées dans `data/btm-content.sqlite` et les photos dans `data/uploads/`. Ces fichiers sont ignorés par Git. Les réglages Vercel ne sont pas encore fournis dans ce dépôt : leur création nécessite l’accès au projet Vercel du propriétaire.

Les photos initiales proviennent des fichiers fournis. Les clichés de Duster et de Logan ont été retouchés pour obtenir une carrosserie blanche. **Vérifier avec l’agence que chaque photo, modèle et caractéristique correspond bien au véhicule commercialisé**. Chaque fiche ne comporte initialement qu’un angle de vue ; le propriétaire peut ajouter des photos dans l’éditeur.

L’adresse précise est fournie sous forme de lien Google Maps, sans adresse postale textuelle validée. Les horaires et textes juridiques initiaux sont des placeholders explicites. Aucun email n’est affiché tant que le propriétaire n’en renseigne pas un. Les avis clients restent masqués tant qu’aucun avis vérifié n’est ajouté dans l’éditeur.

La page Contact propose l’itinéraire et les avis Google. Une carte intégrée pourra être ajoutée après configuration d’une clé [Google Maps Embed API](https://developers.google.com/maps/documentation/embed/embedding-map) ; aucune clé n’est incluse dans ce frontend.

## Parcours de réservation

Le catalogue charge les véhicules actifs depuis Supabase, avec recherche, filtres, tri et contrôle de disponibilité. Les lieux et les dates sont gardés en `sessionStorage` pour faciliter la navigation. **Les coordonnées du client ne sont pas enregistrées dans le navigateur.** Chaque tranche de 24 heures commencée compte pour un jour, avec un minimum de trois jours. Les lieux, options et réductions longue durée sont modifiables dans `/gestion/contenu`; les tarifs journaliers et cautions opérationnels restent gérés dans Supabase.

Le parcours comporte cinq écrans : véhicule/dates, options/coordonnées, récapitulatif, paiement et résultat. Le récapitulatif peut être copié ou ouvert dans WhatsApp. L’ouverture de WhatsApp ne confirme rien.

Sur l’écran de paiement, le propriétaire peut afficher l’acompte, le paiement intégral ou les deux, choisir le mode initial et définir le pourcentage d’acompte. Le mode actuel est une **simulation** : aucun moyen réel n’est affiché et aucune donnée bancaire n’est saisie. Les états réussi, refusé, annulé et en attente peuvent être testés. Même après un « succès » simulé, la réservation reste en attente de validation par l’agence.

## Backend et limites actuelles

Le serveur recalcule la durée, les options, les frais, les réductions, l’avance et le total; il contrôle les conflits dans une transaction Supabase. Les statuts de paiement et de réservation sont séparés, les opérations sensibles sont restreintes par rôle et les tentatives de paiement sont idempotentes.

Avant une mise en production commerciale, remplacer `/api/payments/demo` par un prestataire compatible avec l’activité et le Maroc, vérifier ses notifications signées côté serveur et valider les conditions, la conservation des documents et les sauvegardes. Un retour navigateur sur une page « succès » ne doit jamais suffire à confirmer un paiement réel.

Le dépôt inclut les contrats générés et les dossiers privés CIN/permis ; le paiement bancaire en ligne reste simulé. La création de comptes et les opérations Supabase d’administration doivent rester réservées au propriétaire.

## Signatures et contrats

Le propriétaire dispose de `/gestion/signature` : dessin au doigt/stylet/souris, import PNG, annulation de trait, remplacement, suspension, nom et fonction du signataire, autorisation explicite et historique des versions. Les signatures sont stockées dans des tables privées séparées du contenu public. Les réceptionnistes ne peuvent pas accéder aux réglages ni aux archives.

Pour activer les contrats, saisir les conditions complètes de location, confirmer leur validation et activer l’apposition pour les contrats. Dans une réservation confirmée, « Afficher le lien de signature » permet au propriétaire de copier le lien personnel à transmettre au locataire. Le lien est également disponible dans le résultat de réservation et le reçu. Le client lit le contrat, dessine sa signature, confirme son nom et son consentement, puis télécharge le PDF comportant les deux signatures.

Chaque contrat conserve les coordonnées, véhicule, dates, tarif, caution, kilométrage, conditions et signature de l’agence utilisés lors de son émission. Les brouillons expirent après sept jours ; une réservation modifiée doit être relue et signée sur un nouveau brouillon. Un seul contrat signé est accepté par réservation. Les exemplaires signés sont immuables dans l’application et archivés dans la gestion ; une correction après signature nécessite un futur parcours d’avenant, jamais l’écrasement du document. La suspension de la signature des contrats bloque les validations en cours mais laisse les PDF signés accessibles.

Il s’agit de **signatures graphiques avec consentement, date serveur et empreinte SHA-256 du contenu**, sans certificat de signature PDF, sans authentification OTP et sans preuve indépendante d’identité ou d’horodatage. Le lien personnel donne accès au contrat : l’agence doit vérifier l’identité et le communiquer uniquement au locataire. Ne pas présenter ce parcours comme une signature certifiée. Le contrôle CIN/permis et l’état des lieux restent à effectuer par l’agence ; ils ne sont pas automatisés par ce module.

Les tables `agency_signature_versions`, `receipt_signature_snapshots` et `rental_contracts` sont créées dans le stockage CMS (SQLite local ou PostgreSQL via `DATABASE_URL`). Les signatures ne sont jamais envoyées dans le contenu public du site ni stockées dans Vercel Blob public. Configurer PostgreSQL persistant, l’accès privé, les sauvegardes et une politique de conservation avant un déploiement. Le PDF reçu reste un justificatif distinct du contrat.

## Checklist de publication

- Valider la flotte, les tarifs, les photos, le kilométrage, l’assurance, les cautions et les frais avec l’agence.
- Compléter les horaires, l’adresse postale et les pages légales/conditions/confidentialité.
- Relire les traductions anglaise et arabe avec l’agence.
- Configurer et tester le backend, le prestataire de paiement, les états de retour et les notifications serveur.
- Retirer `robots: { index: false }` de `app/layout.tsx` uniquement quand les contenus et intégrations de production sont validés.

## Exploitation quotidienne

Les modules départ/retour, entretien, dépenses, agences partenaires, accidents/amendes, documents privés, alertes, factures et rentabilité sont accessibles depuis le menu de gestion. Voir [le guide des opérations](docs/operations.md) pour les parcours, permissions, stockage, exports et la migration de sécurité du planning à appliquer sur Supabase.
#   B T M - - C A R  
 
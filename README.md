# BTM-CAR — frontend de location de voitures

Site public responsive et espace de gestion pour l’agence **BTM-CAR** à Casablanca, construits avec **Next.js 16, React 19 et TypeScript**. Le propriétaire peut modifier les informations publiques depuis `/gestion/contenu` : coordonnées, horaires, flotte, prix, cautions, frais, réductions longue durée, photos, avis, textes et pages légales. Le parcours de réservation et de paiement reste une démonstration tant que les services opérationnels ne sont pas reliés. Il n’y a ni réservation confirmée, ni contrat signé, ni transaction réelle dans ce dépôt seul.

## Démarrer

```bash
npm install
npm run dev
```

Pour tester la connexion propriétaire en local, copier `.env.example` vers `.env.local` et renseigner au minimum `CMS_OWNER_EMAIL` et `CMS_OWNER_PASSWORD` (12 caractères minimum). Sans `DATABASE_URL`, SQLite local est utilisé. Ouvrir `http://localhost:3000`. Pour produire et lancer la version de production :

```bash
npm run build
npm run start
```

## Organisation

| Élément | Fichier |
| --- | --- |
| Valeurs initiales du site public | `lib/site-data.ts` et `lib/site-content.ts` |
| Stockage des modifications et connexion propriétaire | `lib/cms-store.ts` et `app/api/gestion/content/` |
| Éditeur du contenu public | `components/site-editor.tsx` et `app/gestion/contenu/` |
| Couleurs, typographie, mise en page et points de rupture | `app/globals.css` (variables `:root`) |
| Traductions français, anglais, arabe | `lib/i18n.ts` |
| Calcul de durée, prix et validations | `lib/rental.ts` |
| Catalogue affiché au public | `lib/cms-store.ts` (base de données ou SQLite local) |
| Simulation de paiement à remplacer par une session sécurisée | `lib/payment-service.ts` |
| Photos du catalogue et logo | `public/fleet/` et `public/btm-drive-logo.jpg` |
| Pages publiques | `app/` |
| Composants de pages et parcours client | `components/` |
| Espace propriétaire et réceptionniste | `app/gestion/` et `components/admin-*.tsx` |
| Connexion au backend de gestion | `app/api/gestion/`, `lib/admin-backend.ts` et `lib/admin-client.ts` |

## Espace de gestion

Ouvrir `/gestion/connexion`. Le compte propriétaire configuré par `CMS_OWNER_EMAIL` et `CMS_OWNER_PASSWORD` accède à `/gestion/contenu` sans backend opérationnel externe. Le mot de passe initial est enregistré sous forme de dérivé cryptographique, puis peut être changé depuis l’onglet Sécurité. Les modifications sont sauvegardées avec un numéro de version et un historique des vingt dernières versions. Elles apparaissent sur le site public après rechargement. Le mot de passe n’est pas conservé dans le navigateur.

Le reste de l’espace de gestion (planning, demandes, clients, paiements, état de la flotte et équipe) utilise toujours l’API opérationnelle externe. Une fois cette API raccordée, le propriétaire peut aussi gérer ces opérations et la réceptionniste reçoit ses droits limités. Les tarifs de l’éditeur public et ceux du backend opérationnel devront être synchronisés lors de ce raccordement.

Le backend des réservations n’est pas présent dans ce dossier et son contrat n’a pas encore été communiqué. Les données opérationnelles exigent le raccordement décrit dans [docs/gestion-api.md](docs/gestion-api.md). Le planning affiche uniquement les événements renvoyés par cette API et ne prouve pas la disponibilité d’un véhicule.

### Déploiement sur Vercel

1. Connecter une base **Neon Postgres** au projet Vercel et renseigner `DATABASE_URL` pour les environnements voulus. Le système de fichiers des fonctions Vercel n’est pas persistant.
2. Connecter un espace **Vercel Blob public** pour les photos et vérifier que `BLOB_READ_WRITE_TOKEN` est présent.
3. Définir `CMS_OWNER_EMAIL` et un `CMS_OWNER_PASSWORD` initial d’au moins douze caractères dans les variables serveur de Vercel. Ne pas préfixer ces variables par `NEXT_PUBLIC_`. Après la première connexion, changer le mot de passe dans l’éditeur. Conserver l’accès à la base et prévoir ses sauvegardes.
4. Déployer le projet, ouvrir `/gestion/connexion`, modifier une valeur de test puis vérifier sa présence sur le site public et après un nouveau déploiement. Le domaine `.com` peut ensuite pointer vers ce déploiement.

En local, sans `DATABASE_URL`, les données sont enregistrées dans `data/btm-content.sqlite` et les photos dans `data/uploads/`. Ces fichiers sont ignorés par Git. Les réglages Vercel ne sont pas encore fournis dans ce dépôt : leur création nécessite l’accès au projet Vercel du propriétaire.

Les photos initiales proviennent des fichiers fournis. Les clichés de Duster et de Logan ont été retouchés pour obtenir une carrosserie blanche. **Vérifier avec l’agence que chaque photo, modèle et caractéristique correspond bien au véhicule commercialisé**. Chaque fiche ne comporte initialement qu’un angle de vue ; le propriétaire peut ajouter des photos dans l’éditeur.

L’adresse précise est fournie sous forme de lien Google Maps, sans adresse postale textuelle validée. Les horaires et textes juridiques initiaux sont des placeholders explicites. Aucun email n’est affiché tant que le propriétaire n’en renseigne pas un. Les avis clients restent masqués tant qu’aucun avis vérifié n’est ajouté dans l’éditeur.

La page Contact propose l’itinéraire et les avis Google. Une carte intégrée pourra être ajoutée après configuration d’une clé [Google Maps Embed API](https://developers.google.com/maps/documentation/embed/embedding-map) ; aucune clé n’est incluse dans ce frontend.

## Parcours de réservation

Le catalogue propose huit exemples initiaux, avec recherche, filtres et tri. Les lieux et les dates sont gardés en `sessionStorage` pour faciliter la navigation. **Les coordonnées du client ne sont pas enregistrées dans le navigateur.** Le calcul prend chaque tranche de 24 heures commencée pour un jour, minimum un jour. Cette règle est définie dans `lib/rental.ts`. Les frais de lieux, les options, les réductions longue durée et la caution sont modifiables dans `/gestion/contenu`.

Le parcours comporte cinq écrans : véhicule/dates, options/coordonnées, récapitulatif, paiement et résultat. Le récapitulatif peut être copié ou ouvert dans WhatsApp. L’ouverture de WhatsApp ne confirme rien.

Sur l’écran de paiement, le propriétaire peut afficher l’acompte, le paiement intégral ou les deux, choisir le mode initial et définir le pourcentage d’acompte. Le mode actuel est une **simulation** : aucun moyen réel n’est affiché et aucune donnée bancaire n’est saisie. Les états réussi, refusé, annulé et en attente peuvent être testés. Même après un « succès » simulé, la réservation reste en attente de validation par l’agence.

## Raccordement futur au backend

1. Synchroniser les véhicules et tarifs validés de l’éditeur public avec le futur backend opérationnel.
2. Ajouter un contrôle serveur de disponibilité qui bloque les conflits avant toute confirmation.
3. Envoyer la demande à l’API et calculer **à nouveau** durée, options, frais, caution, acompte et total côté serveur. Ne jamais faire confiance au montant transmis par le navigateur.
4. Choisir un prestataire compatible avec l’activité et le Maroc. Le serveur crée une session de paiement sécurisée et renvoie son URL ou les paramètres de ses composants officiels. Afficher uniquement les méthodes réellement activées chez ce prestataire.
5. Traiter la notification du prestataire sur le serveur, vérifier sa signature et interroger son API si nécessaire. Un retour navigateur sur une page « succès » ne prouve pas le paiement.
6. Mettre à jour séparément les statuts **paiement** et **réservation**. Confirmer la réservation uniquement après disponibilité, montant et paiement validés par le serveur et selon les règles de l’agence.
7. Ajouter les protections contre les doublons, un identifiant de demande et une stratégie de reprise en cas d’échec. Aucune clé secrète ni donnée complète de carte ne doit être exposée dans ce frontend.

Le contenu du cahier des charges distingue le Pack Essentiel du Pack Premium. Ce dépôt implémente le frontend public et les premières vues internes. Il n’inclut pas le backend, la gestion des documents CIN/permis, le contrat généré ni le paiement réel. La création des comptes, le planning avancé et les autres opérations internes dépendront des endpoints effectivement disponibles.

## Avant publication

- Valider la flotte, les tarifs, les photos, le kilométrage, l’assurance, les cautions et les frais avec l’agence.
- Compléter les horaires, l’adresse postale et les pages légales/conditions/confidentialité.
- Relire les traductions anglaise et arabe avec l’agence.
- Configurer et tester le backend, le prestataire de paiement, les états de retour et les notifications serveur.
- Retirer `robots: { index: false }` de `app/layout.tsx` uniquement quand les contenus et intégrations de production sont validés.

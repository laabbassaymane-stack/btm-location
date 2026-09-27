# BTM-CAR — frontend de location de voitures

Site public responsive et espace de gestion pour l’agence **BTM-CAR** à Casablanca, construits avec **Next.js 16, React 19 et TypeScript**. Le visuel fourni porte la marque **BTM DRIVE**, reprise dans l’interface. Le parcours public reste une démonstration tant qu’il n’est pas relié au backend. Les tarifs, modèles, caractéristiques, cautions, options et frais sont **indicatifs**. Il n’y a ni réservation confirmée ni transaction réelle dans ce dépôt seul.

## Démarrer

```bash
npm install
npm run dev
```

Ouvrir `http://localhost:3000`. Pour produire et lancer la version de production :

```bash
npm run build
npm run start
```

## Organisation

| Élément | Fichier |
| --- | --- |
| Nom, téléphone, WhatsApp, liens, horaires, modes de paiement et tarifs de démonstration | `lib/site-data.ts` |
| Couleurs, typographie, mise en page et points de rupture | `app/globals.css` (variables `:root`) |
| Traductions français, anglais, arabe | `lib/i18n.ts` |
| Calcul de durée, prix et validations | `lib/rental.ts` |
| Catalogue local à remplacer par une API | `lib/catalog-service.ts` |
| Simulation de paiement à remplacer par une session sécurisée | `lib/payment-service.ts` |
| Photos du catalogue et logo | `public/fleet/` et `public/btm-drive-logo.jpg` |
| Pages publiques | `app/` |
| Composants de pages et parcours client | `components/` |
| Espace propriétaire et réceptionniste | `app/gestion/` et `components/admin-*.tsx` |
| Connexion au backend de gestion | `app/api/gestion/`, `lib/admin-backend.ts` et `lib/admin-client.ts` |

## Espace de gestion

Ouvrir `/gestion/connexion`. Le propriétaire peut consulter les opérations, traiter les réservations et paiements manuels, modifier le tarif et l’état des véhicules, et consulter l’équipe. La réceptionniste peut consulter les véhicules, traiter les réservations et saisir des paiements manuels ; les réglages des véhicules et la page Équipe sont réservés au propriétaire. Les appels privés passent par des routes Next.js qui vérifient la session auprès du backend à chaque requête. Le mot de passe n’est pas conservé dans le navigateur.

Le backend n’est pas présent dans ce dossier et son contrat n’a pas encore été communiqué. La connexion réelle et les données de gestion exigent le raccordement décrit dans [docs/gestion-api.md](docs/gestion-api.md). Une API non configurée produit un message explicite, sans faux tableau de bord connecté.

Les photos proviennent des fichiers fournis. Les clichés de Duster et de Logan ont été retouchés pour obtenir une carrosserie blanche. **Vérifier avec l’agence que chaque photo, modèle et caractéristique correspond bien au véhicule commercialisé**. Chaque fiche ne comporte actuellement qu’un angle de vue ; ajouter d’autres photos du même véhicule dans son tableau `gallery`.

L’adresse précise est fournie sous forme de lien Google Maps, sans adresse postale textuelle validée. Les horaires et textes juridiques sont des placeholders explicites. Aucun email n’est affiché, conformément aux informations reçues. Les avis clients restent masqués tant qu’aucun avis vérifié n’est renseigné dans `reviews`.

La page Contact propose l’itinéraire et les avis Google. Une carte intégrée pourra être ajoutée après configuration d’une clé [Google Maps Embed API](https://developers.google.com/maps/documentation/embed/embedding-map) ; aucune clé n’est incluse dans ce frontend.

## Parcours de réservation

Le catalogue propose huit exemples, avec recherche, filtres et tri. Les lieux et les dates sont gardés en `sessionStorage` pour faciliter la navigation. **Les coordonnées du client ne sont pas enregistrées dans le navigateur.** Le calcul prend chaque tranche de 24 heures commencée pour un jour, minimum un jour. Cette règle, les frais de lieux, les options et la caution sont modifiables dans `lib/rental.ts` et `lib/site-data.ts`.

Le parcours comporte cinq écrans : véhicule/dates, options/coordonnées, récapitulatif, paiement et résultat. Le récapitulatif peut être copié ou ouvert dans WhatsApp. L’ouverture de WhatsApp ne confirme rien.

Sur l’écran de paiement, `agency.payment.allowedModes` permet d’activer l’acompte, le paiement intégral ou les deux ; `mode` définit le choix initial et `depositPercent` son pourcentage. Le mode actuel est une **simulation** : aucun moyen réel n’est affiché et aucune donnée bancaire n’est saisie. Les états réussi, refusé, annulé et en attente peuvent être testés. Même après un « succès » simulé, la réservation reste en attente de validation par l’agence.

## Raccordement futur au backend

1. Remplacer `catalogService` par la lecture des véhicules et tarifs validés depuis l’API.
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

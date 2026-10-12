# Lot (c) — fiche véhicule

Branche : `redesign-client-webapp`. Les lots (a) et (b) sont conservés. Aucun push, fusion ou déploiement.

## Fichiers du lot

Modifiés :

- `app/vehicules/[slug]/page.tsx` : raccordement au nouveau composant public, lectures du véhicule et metadata existantes conservées.
- `app/ui/vehicle.css` : styles dédiés `.client-vehicle-detail`, hiérarchie responsive, galerie, conditions et barre d’action unique.
- `lib/i18n.ts` : treize clés ajoutées en FR/EN/AR ; aucune ancienne clé de contrat, consentement ou reçu changée.

Créé :

- `components/client/vehicle-detail.tsx` : fiche publique, réutilisant `BottomSheet`, `TripFields` et `ClientVehicleCard` du lot (b).

Les modifications déjà présentes des lots précédents ne font pas partie de cette liste. Aucun changement dans le wizard, le contrat, le reçu, `app/api`, `app/gestion`, `supabase`, les bibliothèques métier, `types/database.types.ts`, `proxy.ts` ou la configuration de déploiement.

## Comportement

- Nom, tarif journalier et caractéristiques avant la galerie. La galerie tactile, le sens inversé en arabe, les vignettes et le dialog d’agrandissement sont conservés. Les images éditoriales configurées dans le CMS sont utilisées lorsqu’elles existent.
- Conditions, kilométrage et franchise sont présentés explicitement, sans accordéon, avant la barre d’action dans l’ordre du document.
- Une seule barre d’action fixe, sur mobile et desktop ; pas de bloc latéral « Réserver » supplémentaire. Le bouton ouvre le wizard existant, sans créer de réservation. La mention de confirmation par l’agence reste visible.
- La période est affichée et modifiable dans la sheet du lot (b). Le brouillon fermé sans application ne change pas le trajet.
- `validateTrip(trip)` est exécuté avant `estimate()` : durée trop courte, dates invalides/passées ou livraison sans adresse masquent le total. La barre revient au tarif par jour. Aucun calcul métier recodé.
- Le total estimatif issu de `estimate()` et la franchise du véhicule restent séparés ; la franchise n’est jamais ajoutée au total du trajet. Les montants utilisent `money()` et sont isolés avec `bdi` pour le RTL.
- Indisponibilité : message explicite et « Changer les dates » remplace « Réserver ». Chargement, erreur et réponse incomplète n’affichent aucun succès de disponibilité ; une nouvelle tentative est proposée en erreur.
- WhatsApp est secondaire, indique qu’il ne crée pas de réservation et prépare un message traduit mentionnant le véhicule. Aucun appel de création n’est effectué par ce lien.
- Les véhicules similaires sont conservés avec les cartes du lot (b).

## Clés i18n ajoutées

`clientExcessTitle`, `clientReserve`, `clientReserveRequest`, `clientDailyRate`, `clientTripEstimate`, `clientExcessSeparate`, `clientChangeDates`, `clientVehicleUnavailable`, `clientWhatsappNoBooking`, `clientWhatsappInformationOnly`, `clientVehicleWhatsappMessage`, `clientKmPerDay`, `clientNo`.

Les libellés de période, de galerie, de conditions et les erreurs déjà disponibles sont réutilisés. Le consentement canonique et les textes du contrat ne sont jamais modifiés.

## Vérifications exécutées

- `npm run lint` : exit 0, zéro erreur ; deux avertissements existants (`setMode`, `locale`).
- ESLint ciblé sur `components/client/vehicle-detail.tsx` : exit 0.
- `node node_modules/typescript/bin/tsc --noEmit --incremental false` : exit 0.
- `npm test` : 56 tests réussis, zéro échec.
- `node node_modules/next/dist/bin/next build --webpack` : exit 0 ; compilation et TypeScript réussis. Avertissement existant de type de module pour `tailwind.config.ts`.
- Six scénarios navigateur Edge local : FR/EN/AR × 360 × 900 / 1440 × 900. Tous réussis. Aucun débordement horizontal ni erreur JS. Axe sur les pages et dialogs contrôlés : zéro violation A/AA.
- Contrôles : ordre des informations, unique action de réservation, estimation égale à celle de la bibliothèque existante, franchise distincte, absence de total pour durée <3 jours et livraison sans adresse, période inconnue sans dates, modification/appliquer/fermer sans appliquer.
- Galerie : changement par vignette, glissement tactile simulé avec inversion RTL, absence d’ouverture accidentelle après glissement, agrandissement, fermeture Échap et focus rendu au bouton d’origine.
- Disponibilité : véhicule disponible, indisponible, HTTP 503, réponse vide/incomplète, puis nouvelle tentative. Aucun « disponible » lors des erreurs.
- WhatsApp : URL et message vérifiés dans les trois langues, sans envoyer de message. Cartes similaires vérifiées.
- `git diff --check` : réussi. Les chemins protégés et les parcours exclus restent inchangés.

## Isolation et captures

La vraie route serveur de fiche est utilisée. Les lectures Supabase sont remplacées par un serveur local de fixtures GET-only ; le CMS utilise une base SQLite de test sous `tmp/client-detail-local`. Les requêtes navigateur distantes et toutes les écritures HTTP sont bloquées. Aucune réservation, donnée distante ou session réelle n’a été créée/modifiée.

La galerie de test contient plusieurs images locales pour exercer le glissement. Ces fixtures ne certifient pas la correspondance commerciale des photos d’un véhicule.

Pour chaque langue et largeur, les captures sont : `detail-*`, `estimated-*`, `full-detail-*`, `dates-*`, `gallery-*`, `unavailable-*`, `network-error-*`. Résultats machine : `qa-results.json`.

## Non exécuté / limites

- Docker/Supabase réel (`test:db`, `test:team`) : stack locale indisponible ; aucun résultat réussi revendiqué.
- Preview distant, disponibilité réelle et sessions métier : non testés.
- Téléphones physiques, clavier natif, safe area réelle et lecteurs d’écran : non testés. Les interactions tactiles sont simulées dans Edge ; les captures utilisent les largeurs demandées.
- Wizard, contrat, reçu, comptabilité, PWA : hors du lot et non modifiés.

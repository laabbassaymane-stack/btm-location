# Lot (b) — accueil et catalogue

Branche : `redesign-client-webapp`. Aucun push, fusion ou déploiement. Les changements déjà présents du lot (a) sont conservés.

## Fichiers du lot (b)

Modifiés :

- `app/page.tsx`
- `app/vehicules/page.tsx`
- `app/ui/home.css`
- `app/ui/catalogue.css`
- `lib/i18n.ts` (ajouts FR/EN/AR uniquement)

Créés :

- `components/client/home-page.tsx`
- `components/client/catalogue-page.tsx`
- `components/client/vehicle-card.tsx`
- `components/client/trip-fields.tsx`
- `components/client/bottom-sheet.tsx`

Les composants historiques partagés restent inchangés pour préserver la fiche véhicule et les autres parcours. Aucune modification dans `app/gestion`, `app/api`, `supabase`, `lib/rental.ts`, les autres bibliothèques métier, `types/database.types.ts`, `proxy.ts`, la fiche véhicule, la réservation, le contrat ou le reçu.

## Clés i18n ajoutées en français, anglais et arabe

`clientHomeTitle`, `clientChooseCar`, `clientMinimumDays`, `clientReturnAdjusted`, `clientNeedHelp`, `clientAboutServices`, `clientPerDay`, `clientSeats`, `clientBags`, `clientViewCar`, `clientAvailableDates`, `clientAvailabilityUnknown`, `clientCatalogueTitle`, `clientCatalogueIntro`, `clientSelectedPeriod`, `clientEditDates`, `clientApplyDates`, `clientDatesUnknown`, `clientAvailabilityError`, `clientAvailabilityChecked`, `clientRetryAvailability`, `clientActiveFilters`, `clientRemoveFilter`, `clientVehicleResults`, `clientNoAvailability`, `clientNoFilterResults`, `clientChangePeriod`, `clientChangeFilters`, `clientSeeVehicles`, `clientVehiclesUnit`.

Les nouveaux composants utilisent les textes CMS par le provider existant, sans écriture du contenu CMS. Le titre d’accueil personnalisé reste prioritaire ; le titre court est le défaut. Les formulations de démonstration et de location pour une journée ne sont plus utilisées dans ces deux écrans. Les textes des écrans explicitement exclus de ce lot ne sont pas corrigés indirectement via les anciennes clés i18n.

## Vérifications exécutées

- `npm run lint` : exit 0, zéro erreur ; deux avertissements existants (`setMode`, `locale`).
- ESLint ciblé sur les cinq nouveaux composants publics : exit 0.
- `node node_modules/typescript/bin/tsc --noEmit --incremental false` : exit 0.
- `npm test` : 56 tests réussis, zéro échec.
- `node node_modules/next/dist/bin/next build --webpack` : exit 0, compilation et TypeScript réussis. Avertissement existant de type de module pour `tailwind.config.ts`.
- Navigateur Edge local, build de production, FR/AR, 360 × 900 et 1440 × 900 : quatre scénarios complets réussis. Aucun débordement horizontal ni erreur JS. Axe sur les pages et sheets contrôlées : zéro violation A/AA.
- Contrôles : aide minimum trois jours immédiate, annonce d’ajustement automatique du retour, changement de période, brouillon des filtres, application, reset sans application, fermeture Échap, focus piégé/restauré, compteur/puces, URL conservée au rechargement et retour arrière.
- États de disponibilité testés : sans dates, réponse complète disponible, aucun véhicule disponible, filtres sans résultat, HTTP 503, réponse partielle/vide et nouvelle tentative. En panne, aucun badge « disponible ».
- API remplacées par fixtures locales en navigateur, toutes les écritures HTTP et requêtes distantes bloquées. Le stockage du trajet ne contient que `start`, `end`, `pickup`, `dropoff` ; aucun client, adresse ou jeton. Aucune réservation créée.
- `git diff --check` : réussi. Les fichiers protégés sont inchangés.

## Captures

Chaque vue existe pour `fr`/`ar` et `360`/`1440` :

- `home-{langue}-{largeur}.png`
- `catalogue-{langue}-{largeur}.png`
- `filters-{langue}-{largeur}.png`
- `network-error-{langue}-{largeur}.png`

Résultats machine : `qa-results.json`. Ces images montrent des données de catalogue et dates de test isolées, pas une session de recette distante.

## Non exécuté / limites

- Docker/Supabase (`test:db`, `test:team`) : stack locale indisponible ; aucun succès revendiqué.
- Recette sur le Preview déployé, disponibilité réelle, sessions personnel ou dossiers clients réels : non exécutées.
- Appareils physiques, clavier mobile natif, safe area réelle et lecteurs d’écran : non testés ; les propriétés CSS et interactions clavier sont vérifiées dans Edge.
- Anglais : traductions ajoutées et typées ; pas de capture ni scénario navigateur EN dans cette demande.
- PWA, fiche véhicule, wizard, contrat, reçu et comptabilité : hors de ce lot et non modifiés. Les règles de prix et de durée sont réutilisées ; aucune API ni règle métier nouvelle.

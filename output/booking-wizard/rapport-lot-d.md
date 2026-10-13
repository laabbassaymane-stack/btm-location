# Livraison du lot (d) — Wizard de réservation

12 octobre 2026 · branche `redesign-client-webapp`.

Quatre étapes de saisie et un résultat distinct : véhicule/dates, options/lieux, coordonnées, récapitulatif puis demande envoyée en attente de confirmation. Le paiement en ligne et son écran sont retirés. La référence affichée vient de la réponse serveur mockée ; aucun lien de contrat anticipé.

Le passage de la première étape valide uniquement les dates avec un contexte neutre. Le trajet réel est validé à la deuxième étape et avant envoi ; aucun champ réel du payload n’est remplacé. `createReservation`, `estimate`, `money`, `validateTrip`, `validateClient`, le fingerprint et la reprise de soumission existants sont conservés. Un verrou synchrone protège le double clic.

La barre basse de prix utilise uniquement les valeurs de `estimate()`/`money()` et ouvre une sheet. La franchise est séparée. Les coordonnées restent en mémoire ; seuls dates/lieux et la préférence de langue existante restent en session.

## Vérifications exécutées

- `npm run lint` : réussi, zéro erreur ; un avertissement préexistant (`locale` inutilisé dans `components/info-pages.tsx`).
- ESLint ciblé sur les deux nouveaux composants : réussi.
- `node node_modules/typescript/bin/tsc --noEmit --incremental false` : réussi.
- `npm test` : 56 tests réussis, zéro échec.
- Build de production : `node node_modules/next/dist/bin/next build --webpack`, réussi avec contenu CMS local isolé. Avertissement préexistant sur le type de module de `tailwind.config.ts`. Les blocages EPERM initiaux sur `.next` ont été résolus par l’exécution autorisée du build.
- `node tests/booking-wizard.browser.mjs` : six parcours réussis sur Edge/Chromium headless, FR/EN/AR à 360 et 1440 px, viewport de 900 px de haut et fuseau Africa/Casablanca.
- Axe WCAG A/AA aux états capturés : aucune violation détectée. Ce contrôle automatisé ne constitue pas une certification d’accessibilité.
- Aucun débordement horizontal ni erreur JavaScript observé dans ces parcours.

Cas vérifiés dans les six parcours : véhicule présélectionné, erreurs dates absentes/passées/durée <3 jours, indisponibilité et échec de disponibilité sans promesse de succès, retour avec valeurs conservées, livraison sans adresse, règle des permis affichée, nom/téléphone/email invalide avec association et focus, email vide accepté, vol/commentaire facultatifs, modification de dates/lieux imposant une nouvelle validation, consentement invalidé après changement, sheet de prix et restitution du focus, annulation d’un lien sortant et du retour navigateur conservant la saisie, rejet d’une date devenue passée au moment de l’envoi, refus serveur suivi d’une nouvelle tentative, double clic générant un seul POST, résultat avec référence serveur et aucun paiement enregistré, absence de lien contrat/reçu, confidentialité du stockage et effacement après rechargement.

Les POST de réservation sont tous mockés (un refus puis un succès par parcours). Zéro POST pendant les étapes 1 à 3 et lors de WhatsApp. Toute autre écriture est bloquée. Le mock backend de catalogue accepte uniquement GET ; les réseaux externes sont bloqués. Aucune réservation réelle créée et aucun dossier TEST WEDN ouvert.

## Fichiers du lot

Les modifications préexistantes des lots (a), (b), (c) restent présentes. La liste suivante décrit uniquement ce lot ; le diff Git global de `site-shell.tsx` et `i18n.ts` inclut aussi ces travaux préexistants.

- [app/reservation/page.tsx](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/app/reservation/page.tsx) — Metadata publique sans mention de simulation.
- [app/ui/booking.css](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/app/ui/booking.css) — Wizard responsive, prix fixe unique, sheet, focus et contraste.
- [components/booking-page.tsx](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/components/booking-page.tsx) — Orchestration conservée, quatre étapes, revalidation, verrou de soumission, résultat en attente.
- [components/site-shell.tsx](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/components/site-shell.tsx) — Adaptation limitée à /reservation : la barre de prix remplace la tab bar mobile.
- [components/client/booking-steps.tsx](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/components/client/booking-steps.tsx) — Vues contrôlées : véhicule/dates, options/lieux, coordonnées et conditions ; erreurs reliées aux champs.
- [components/client/booking-behavior.ts](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/components/client/booking-behavior.ts) — Avertissement de sortie/rechargement/retour et adaptation au clavier via visualViewport.
- [lib/i18n.ts](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/lib/i18n.ts) — 19 nouvelles clés dans les trois langues.
- [tests/booking-wizard-fixtures.mts](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/tests/booking-wizard-fixtures.mts) — Contenu et catalogue de recette isolés, sans données personnelles réelles.
- [tests/booking-wizard.browser.mjs](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/tests/booking-wizard.browser.mjs) — Six parcours Playwright ; toutes les écritures interceptées et mockées.

Artefacts de recette : 42 captures individuelles, deux planches de lecture, `results.json` et ce rapport dans `output/booking-wizard/`. Le plan `docs/redesign-client-plan.md` est inchangé.

Aucune modification des API, de la gestion, des règles métier sous `lib/` hors i18n, du contrat, du reçu, des migrations ou du déploiement. Aucune fusion ni aucun push.

## Clés i18n ajoutées

`wizardTrip`, `wizardPlaces`, `wizardClient`, `wizardReview`, `wizardProgress`, `wizardEdit`, `wizardPriceDetails`, `wizardAgencyPayment`, `wizardSending`, `wizardSent`, `wizardContractLater`, `wizardLeave`, `wizardPrivacy`, `wizardFailure`, `wizardTerms`, `wizardLicenceTitle`, `wizardLicence`, `wizardReference`, `wizardIntro`.

Chaque clé est renseignée en FR, EN et AR ; les autres libellés sont réutilisés.

## Captures

[Vue d’ensemble mobile](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/overview-360.png) · [Vue d’ensemble desktop](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/overview-1440.png) · [Résultats JSON](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/results.json)

| Langue / largeur | Étape 1 | Étape 2 | Étape 3 | Étape 4 | Résultat | Prix | Refus serveur |
| --- | --- | --- | --- | --- | --- | --- | --- |
| FR / 360 px | [Véhicule / dates](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-1-fr-360.png) | [Options / lieux](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-2-fr-360.png) | [Coordonnées](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-3-fr-360.png) | [Récapitulatif](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-4-fr-360.png) | [Demande envoyée](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/result-fr-360.png) | [Sheet](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/price-sheet-fr-360.png) | [Refus](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/server-refusal-fr-360.png) |
| FR / 1440 px | [Véhicule / dates](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-1-fr-1440.png) | [Options / lieux](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-2-fr-1440.png) | [Coordonnées](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-3-fr-1440.png) | [Récapitulatif](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-4-fr-1440.png) | [Demande envoyée](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/result-fr-1440.png) | [Sheet](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/price-sheet-fr-1440.png) | [Refus](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/server-refusal-fr-1440.png) |
| EN / 360 px | [Véhicule / dates](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-1-en-360.png) | [Options / lieux](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-2-en-360.png) | [Coordonnées](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-3-en-360.png) | [Récapitulatif](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-4-en-360.png) | [Demande envoyée](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/result-en-360.png) | [Sheet](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/price-sheet-en-360.png) | [Refus](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/server-refusal-en-360.png) |
| EN / 1440 px | [Véhicule / dates](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-1-en-1440.png) | [Options / lieux](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-2-en-1440.png) | [Coordonnées](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-3-en-1440.png) | [Récapitulatif](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-4-en-1440.png) | [Demande envoyée](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/result-en-1440.png) | [Sheet](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/price-sheet-en-1440.png) | [Refus](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/server-refusal-en-1440.png) |
| AR / 360 px | [Véhicule / dates](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-1-ar-360.png) | [Options / lieux](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-2-ar-360.png) | [Coordonnées](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-3-ar-360.png) | [Récapitulatif](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-4-ar-360.png) | [Demande envoyée](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/result-ar-360.png) | [Sheet](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/price-sheet-ar-360.png) | [Refus](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/server-refusal-ar-360.png) |
| AR / 1440 px | [Véhicule / dates](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-1-ar-1440.png) | [Options / lieux](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-2-ar-1440.png) | [Coordonnées](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-3-ar-1440.png) | [Récapitulatif](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/step-4-ar-1440.png) | [Demande envoyée](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/result-ar-1440.png) | [Sheet](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/price-sheet-ar-1440.png) | [Refus](C:/Users/USER/Documents/ChatGPT/BTM-CAR/redesign-gestion-carbone/output/booking-wizard/server-refusal-ar-1440.png) |

## Limites

- Téléphones physiques, vrai clavier Android/iOS, Safari/Firefox, lecteur d’écran, zoom 200 % et mode paysage : non testés. La réduction du viewport simulant le clavier a été testée à 360 px ; la barre se replie sans seconde tab bar.
- Tests Docker/Supabase et intégrations serveur réelles : non exécutés. Toutes les écritures de cette recette sont volontairement mockées.
- Confirmation réelle par l’agence et mise à disposition du contrat : non testées, hors périmètre de ce lot.

## Rejouer la recette locale

1. Exécuter `node node_modules/tsx/dist/cli.mjs tests/booking-wizard-fixtures.mts`.
2. Faire le build `next build --webpack` avec `DATABASE_URL` et `VERCEL` vides, `CMS_DATA_DIR` pointant vers `tmp/wizard-local`, `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54329`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=wizard-fixture` et `SUPABASE_SECRET_KEY=wizard-fixture` (valeurs fictives locales).
3. Exécuter `node tests/booking-wizard.browser.mjs`. Le script lance et arrête son backend GET-only et son serveur Next local sur le port 3120, intercepte les écritures et produit les captures. Edge et les ports 3120/54329 disponibles sont nécessaires.

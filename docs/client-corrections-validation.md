# Correctifs avant validation du redesign client

13 octobre 2026. Suite du commit `20956fc`, destinée à la même branche d’intégration `codex/integrate-admin-vehicle`. Le déploiement Vercel sera effectué par le collaborateur, conformément à la dernière instruction.

## Dates du formulaire

Les champs restent des heures locales **Africa/Casablanca**, indépendantes du fuseau du terminal. `components/client/trip-time.ts` réutilise `casablancaTimeToIso` et `casablancaLocalTime` existants, sans modification de `lib/casablanca-time.ts` ni des services métier.

La disponibilité et le POST reçoivent des instants ISO ; la validation et les estimations existantes reçoivent ces mêmes instants. Les récapitulatifs affichent explicitement le fuseau Casablanca. Les champs partagés de recherche, catalogue, fiche et wizard utilisent ce raccordement.

Les heures ambiguës ou inexistantes sont refusées ; la durée est calculée en temps écoulé, y compris au changement d’heure. Exactement 90 × 24 h est autorisé, une minute de plus est bloquée avant disponibilité, progression ou POST. La borne HTML de retour complète la validation, qui reste appliquée à l’envoi.

Clés ajoutées en FR/EN/AR : `clientDateRules`, `clientErrMaxDays`, `clientErrClockTime`.

## Renouvellement des images PWA

Le cache passe à `btm-client-v2`. Chaque image autorisée est demandée au réseau avec revalidation HTTP (`cache: no-cache`) ; la nouvelle réponse publique remplace l’image précédente au même chemin. Une réponse privée/no-store, non image ou en erreur est transmise sans fallback et retire l’ancienne entrée. Seule une erreur réseau permet d’utiliser la dernière image autorisée.

La liste blanche, la borne de 48 entrées, la sérialisation des écritures et le nettoyage des seuls anciens caches `btm-client-*` restent en place. Aucune mise à jour ou navigation forcée, aucun cache HTML/métier et aucun POST différé.

## Vérifications

- Lint et ESLint des composants modifiés : zéro erreur ; avertissement `locale` préexistant dans `components/info-pages.tsx`.
- TypeScript : réussi (`--noEmit --incremental false`).
- `npm test` : 66 tests réussis. Les nouveaux tests couvrent les fuseaux UTC/New York/Tokyo/Casablanca, le changement d’heure de mars 2026, les heures ambiguës/inexistantes, la borne de 90 jours, le remplacement d’une image et le refus du fallback après réponse privée.
- Build Webpack réussi (`npm run build -- --webpack`), sans modifier la configuration. La limitation locale de Turbopack avec le lien de `node_modules` est documentée dans `docs/pwa-validation.md`.
- Wizard navigateur : FR/EN/AR à 360 et 1440 px, puis EN/New York et AR/Tokyo à 360 px. Vérification des instants de disponibilité et du POST, refus des périodes trop longues avant toute requête, revalidation finale quand le temps avance, conservation des autres champs et payload technique. Captures et résultats dans `output/booking-wizard/`.
- PWA navigateur : FR/EN/AR à 360 et 1440 px. Remplacement réel temporaire de l’image au même chemin, renouvellement de Cache Storage, image de secours hors réseau, absence de jetons et de cache sensible, installation masquée sur wizard/documents, mise à jour en attente sans perte de saisie. Résultats dans `output/pwa/`.

La recette utilise exclusivement des fixtures et écritures mockées ; TEST WEDN n’est pas ouvert. Le wizard utilise une horloge figée au 1er avril 2026 et une période de mai à juillet 2026. Edge local et Node ont montré des données Casablanca différentes pour certaines dates futures (notamment 2030) ; la conversion réutilise les données IANA de chaque runtime. Vérifier les heures exactes sur les navigateurs Android/iOS et le serveur du Preview lors de la recette déployée. La suite Node couvre aussi 2030.

Les images et le SW temporairement modifiés par la recette PWA sont restaurés dans `finally`. Les correctifs de sécurité, comptabilité, finances, signature canonique, API, Supabase, proxy et configuration de plateforme ne sont pas inclus. Installation Android/iOS réelle et parcours déployé restent à tester sur le Preview du commit corrigé.

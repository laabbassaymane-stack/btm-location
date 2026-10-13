# Lot (f) — PWA BTM DRIVE

Implémentation du 12 octobre 2026, dans `redesign-gestion-carbone`. Les changements des lots (a) à (e) déjà présents sont conservés. Aucun changement des API, services métier, documents, wizard, Supabase, proxy ou configuration de déploiement.

## Comportement

- Manifest public : identité, démarrage et scope `/`, standalone, couleurs des tokens, aucune orientation imposée, aucun shortcut privé.
- Quatre icônes PNG dérivées du symbole SVG existant ; symbole maskable centré avec marge de sécurité. Apple touch icon exposée dans le head par la coque publique.
- Installation facultative dans la coque publique : bouton seulement après `beforeinstallprompt`, aide iOS FR/EN/AR. Interface d’installation absente sur `/reservation` et ses sous-routes, gestion et agence.
- Service worker `btm-client-v1`, au maximum 48 entrées, écritures de cache sérialisées. Uniquement les quatre icônes et les images locales sous `/fleet/`, GET de même origine sans query. Les requêtes sensibles restent intégralement au réseau, sans fallback. Les réponses redirigées, privées, no-store, non images ou en erreur ne sont pas stockées.
- Aucun `skipWaiting`, `clients.claim`, rechargement automatique, IndexedDB, push, analytics, background sync ou file de POST. Une mise à jour attend naturellement la fermeture des clients de l’ancien worker.
- Le message réseau traduit ne modifie aucune saisie et ne déclenche aucune requête. **L’ouverture des pages HTML hors connexion n’est pas garantie.**

## Fichiers du lot

- `app/manifest.ts`
- `public/pwa/icon-192.png`, `icon-512.png`, `maskable-512.png`, `apple-touch-icon.png`
- `public/sw.js`
- `components/client/pwa-registration.tsx`, `install-help.tsx`, `network-notice.tsx`
- `components/site-shell.tsx`, `app/ui/shell.css`, `lib/i18n.ts`
- `tests/pwa.test.ts`, `tests/pwa.browser.mjs`
- `docs/pwa-validation.md`

Clés ajoutées en FR/EN/AR : `clientInstall`, `clientInstallIos`, `clientInstallIosHelp`, `clientOffline`.

## Validation locale

- `npm run lint` : zéro erreur, un avertissement préexistant dans `components/info-pages.tsx` (`locale` inutilisé). ESLint ciblé sur les nouveaux composants et le manifest : réussi.
- `node node_modules/typescript/bin/tsc --noEmit --incremental false` : réussi.
- `npm test` : 62 tests réussis, dont trois tests PWA (manifest et dimensions PNG, exclusions du SW, cache borné et nettoyage isolé).
- `npm run build` : Turbopack échoue sur le lien de `node_modules` hors de la racine du projet. `npm run build -- --webpack` : réussi, sans modification de configuration.
- `node tests/pwa.browser.mjs` : Edge/Chromium headless, FR/EN/AR × 360/1440 px. Manifest découvert dans le HTML, SW HTTP 200 JavaScript sans redirection, contrôle actif, cache réel contenant seulement l’icône et l’image de flotte demandées. Contrat, reçu, API, gestion et agence exclus ; aucun jeton en Cache Storage.
- Bouton testé avec événement d’installation simulé ; aide iOS testée avec user agent simulé. Installation absente dans le wizard et les documents. Déconnexion/reconnexion sans succès fictif ni replay de POST. Une nouvelle version du SW reste en attente sans navigation et sans modification du champ rempli.
- Captures sous `output/pwa/`, résultats dans `output/pwa/results.json`. Le placement du bandeau est aussi contrôlé par rapport à l’en-tête fixe et l’absence de débordement vérifiée.

La recette utilise les fixtures documentaires locales du lot (e), un backend local GET-only et des écritures entièrement mockées. Préparation : `node node_modules/tsx/dist/cli.mjs tests/document-fixtures.mts`. TEST WEDN n’a jamais été ouvert. Le test navigateur ajoute temporairement un commentaire au SW pour provoquer une mise à jour puis restaure son contenu dans `finally` ; ne pas l’exécuter simultanément avec un autre test SW.

## Limites

Installation réelle Android/iOS, lancement depuis un écran d’accueil réel, comportement Safari matériel et headers d’une origine HTTPS de déploiement non testés. Les contrôles HTTP concernent le serveur Next local uniquement. Aucune configuration ni aucun header de plateforme n’a été modifié.

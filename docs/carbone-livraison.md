# Livraison Carbone — gestion

Branche locale : `redesign-gestion-carbone`, basée sur `ed08685`. Première proposition coque/accueil validée par « continue », puis écrans suivants refaits dans l’ordre demandé. Un commit par écran ou composant partagé. Aucun déploiement, aucune écriture dans les dossiers réels et aucun changement de TEST WEDN.

## Écrans et version mobile

| Écran | Desktop | Version mobile |
|---|---|---|
| Coque | Groupes Exploitation/Finances/Parc/Administration, menu réduit, recherche des pages accessibles, thème mémorisé | Navigation basse et Plus, en-tête compact, bouton de réservation dans un espace réservé |
| Tableau de bord | Indicateurs existants, réservations récentes, cinq priorités | Priorités en premier, indicateurs adaptatifs et réservations en cartes |
| Réservations | Recherche, statut, tableau, fiche avec bandeau et blocs contrat/franchise repliables | Cartes avec données étiquetées, filtre en panneau inférieur, appel et raccourci WhatsApp |
| Création/modification | Sections, champs et vérification existants dans le nouveau système visuel | Une colonne, champs de 48 px, taille de texte 16 px, barre d’actions collante quand la structure existante la permet |
| Paiements | Location, historique, corrections et franchise visuellement séparés | Formulaires larges, mouvements en cartes, confirmations et états d’attente conservés |
| Planning | Sept colonnes, événements et statuts lisibles | Un jour affiché à la fois, boutons précédent/suivant et glissement ; choix de date dans le panneau mobile |
| Alertes | Priorités avec texte, icône et couleur ; liens existants et actualisation inchangés | Cartes, filtre accessible et contenu sans clignotement |
| Alertes financières | Indicateurs réels, suivi et pagination serveur existants | Filtres en panneau inférieur, lignes transformées en cartes |
| Véhicules | Annuaire et formulaires de parc, caractéristiques et prix | Cartes et formulaire en une colonne, noms de champs conservés |
| Clients | Coordonnées et nombre de locations existants | Cartes avec libellés de données et cible d’appel tactile |
| Franchise | Somme séparée, mouvements, retenues et décisions avec actions différenciées | Montants et champs lisibles, mouvements en cartes, confirmations existantes conservées |
| Départs/retours | Composition commune liste/dossier, constat et signature | Sections repliables informations/km/carburant/dommages/validation, signature pleine largeur et ajout de photos compatible caméra mobile ; même validation qu’avant |
| Entretien | Liste/dossier, immobilisations et échéances existantes | Dossiers en cartes et formulaire tactile |
| Dépenses | Liste/dossier, montants et état de règlement | Cartes et saisie sur une colonne |
| Partenaires | Liste/dossier, informations et actions d’affectation existantes | Cartes et formulaire, verrouillages d’affectation conservés |
| Incidents | Liste/dossier, suivi et pièces privées | Dossiers en cartes, preuves et champs adaptatifs |
| Documents clients | Liste/dossier selon les droits existants | Cartes et pièces avec aperçu |
| Factures | Préparation/émission existantes, document figé signalé par cadenas | Dossier lisible et actions existantes ; téléchargements inchangés |
| Frais de retour | Module et circuit source conservés, liste/dossier dans Carbone | Historique en cartes et détails lisibles, sans modification de la logique d’encaissement |
| Contenu | Sections, contrôles CMS et aperçu dans les nouvelles surfaces | Sections et champs sur une colonne, barre d’enregistrement collante |
| Signature agence | Grande zone blanche, annuler/effacer existants et archive | Canvas pleine largeur et contrôles tactiles |
| Équipe | Annuaire, invitation et actions existantes | Membres en cartes, formulaire d’invitation tactile |
| Historique | Filtres, lecture seule et détails ; pagination serveur conservée | Cartes de données et détails lisibles |
| Rentabilité | Quatre agrégats existants, tableau et exports | Indicateurs sur deux colonnes, résultats en cartes |
| Archive | Sections de l’archive et avertissements existants | Une composition lisible sur téléphone, téléchargement inchangé |
| Impression | Document existant, papier blanc et texte noir, en-tête agence | Consultation adaptée ; impression sans navigation ni boutons |

Les nouveaux composants de tableau déduisent les libellés mobiles de leurs vrais en-têtes. Ils conservent chaque cellule, lien et handler. Les grandes listes locales sont présentées par pages de 25 lignes ; les écrans déjà paginés par le serveur gardent leur pagination. Les dates, prix, soldes et totaux ne sont pas recalculés autrement.

## Périmètre protégé

- Aucun fichier modifié dans `lib/`, `app/api/`, `supabase/` ou `types/`.
- Props métier, appels aux services, textes existants, noms des champs, required/disabled/readOnly et handlers d’actions conservés.
- Règles de rôles et permissions, contrôles de disponibilité, vérification puis enregistrement, idempotence et confirmations conservés.
- Calculs de location, solde et franchise, états et verrouillages des documents inchangés.
- Réactualisation des alertes à 60 secondes conservée ; position de défilement contrôlée.
- Comparaison AST des 17 composants métier : appels de services/validation/calcul et attributs de champs/actions identiques à la version précédant cette phase.
- Le retour arrière du dessin des constats n’a pas été ajouté : l’utilisateur a choisi explicitement de conserver la logique actuelle et « Effacer ».

Le raccourci WhatsApp ne change pas les coordonnées enregistrées. Il prépare un lien à partir du téléphone déjà disponible ; aucun message n’a été envoyé pendant les tests.

## Vérifications

Build webpack/TypeScript, lint ciblé et 54 tests de contrats réussis après chaque famille d’écrans, avec suites opérations, signatures et partenaires. Le lint du projet passe sans erreur ; cinq avertissements d’imports/variables non utilisés restent préexistants (setMode, locale, StaffClient, StaffPayment, TranslationKey).

QA navigateur : 21 vues, 360/390/430 px, tablette 768 × 1024 et 1024 × 768, desktop 1440 px, thèmes sombre et clair. La matrice complète passe 61 contrôles ; la reprise ciblée des cinq vues retouchées passe 29 contrôles supplémentaires, y compris le filtre mobile, l’ouverture de dossier, le contact et l’impression. Aucun débordement horizontal de page, erreur JS ou écriture HTTP dans ces tests. Axe ne signale pas de violation WCAG A/AA dans les états contrôlés.

Les captures utilisent les composants réels et des réponses locales simulées : collections vides pour les aperçus généraux et fixture TEST-CARBONE pour le dossier/listes de test. Les adaptateurs Next de navigation sont remplacés dans cet aperçu isolé. Ces captures ne représentent pas les chiffres de l’agence et ne constituent pas une recette de la base déployée.

Les tests SQL et Auth/team complets ne peuvent pas être exécutés : Docker/Podman absent. Le sélecteur de capture de `tests/team.integration.mjs` a été adapté de `.admin-card` à `.cb-panel`, sans changer ses assertions ou scénarios.

## Profils et limites

La coque et les menus ont été comparés à la source pour propriétaire, réceptionniste et CMS. Toutes les vues ont été ouvertes avec un réceptionniste simulé, sur les largeurs demandées : rendu normal quand le module est autorisé, refus existant quand il est réservé au propriétaire. Les pages propriétaire ne sont donc pas validées comme fonctionnelles pour ce rôle.

Aucun écran n’a été testé avec une **vraie session réceptionniste Supabase** dans cette phase. Les scénarios financiers remplis, les affectations, la signature réelle, les pièces privées et l’émission de documents réels restent à vérifier en recette avec de vraies sessions. La connexion et l’activation ne sont pas refaites dans la liste d’écrans de cette phase.

Le séquencement métier des constats et les modes de paiement restent inchangés : aucune nouvelle logique de progression, de confirmation ou de signature n’a été créée pour rendre les illustrations plus riches. La présentation s’appuie sur les contrôles existants. Les listes gardent le chargement fourni par les services existants ; aucune nouvelle stratégie de chargement réseau n’a été introduite.

## Reproduction et artefacts

- `node scripts/carbone-check.mjs <nom> <fichiers>` : build, lint et suites existantes ; journaux dans `output/carbone/checks/`.
- `node scripts/carbone-boundaries.mjs` : contrôle des limites protégées et des appels/attributs.
- `node scripts/carbone-preview.mjs --screens` : QA complète et captures.
- `node scripts/carbone-preview.mjs --screens --focus` : reprise des cinq vues avec filtres et retouches finales.
- `node scripts/carbone-preview.mjs --serve` : aperçu local de la gestion sur `http://127.0.0.1:3116/gestion`.
- Résultats : `qa-results-full.json`, `qa-results.json`, `boundaries.json` et `print-qa.pdf` dans `output/carbone/`.

## Fichiers modifiés

Styles/layout : `app/gestion/layout.tsx`, `app/gestion/carbone.css`, `app/gestion/carbone-screens.css`.

Composants : `components/admin-shell.tsx`, `admin-views.tsx`, `agency-dashboard.tsx`, `admin-payments.tsx`, `admin-reservation-create.tsx`, `admin-reservation-amend.tsx`, `payment-adjustments-panel.tsx`, `franchise-assurance-panel.tsx`, `contract-preparation.tsx`, `contract-link.tsx`, `site-editor.tsx`, `signature-editor.tsx`, `operations-page.tsx`, `operation-print.tsx`, `admin-history.tsx`, `admin-archive-export.tsx`, `financial-notifications.tsx`.

Bibliothèque : `components/carbone/ui.tsx`, `data-table.tsx`, `planning-rail.tsx`, `filter-sheet.tsx`, `contact-action.tsx`, `inspection-sections.tsx`.

QA/documentation : `scripts/carbone-preview.mjs`, `carbone-check.mjs`, `carbone-boundaries.mjs`, `carbone-restyle.mjs`, `tests/team.integration.mjs` (sélecteur de capture seulement), `docs/carbone-phase-1.md` et ce rapport. Les fichiers générés de `output/carbone/` restent des artefacts locaux.

Vérification supplémentaire des constats : 19 contrôles, avec présence des 15 champs d’origine dans les sections repliables et test de la forme ouverte sur les six tailles. Résultat conservé dans `qa-results-inspection.json`. L’ouverture des sections lors d’une erreur native de champ sert uniquement à rendre le champ visible ; elle ne change aucune validation.

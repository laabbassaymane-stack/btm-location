# Plan de redesign client — BTM DRIVE

Date : 12 octobre 2026. Branche : `redesign-client-webapp`. Base lue : `b1f6e43`, intégration incluant la PR #22. **Ce livrable est un plan : aucune interface ni PWA n’est implémentée.**

Les règles frontend fournies dans la conversation s’ajoutent à `AGENTS.md` du dépôt. Lecture effectuée : `README.md`, `docs/carbone-livraison.md`, `components/booking-page.tsx`, `lib/rental.ts`, `lib/i18n.ts`, les pages publiques sous `app/` et `proxy.ts`. Lecture complémentaire des composants publics, du provider, des styles `app/ui/`, de la disponibilité et du service de réservation pour comprendre leurs raccordements.

Le README décrit encore des paiements simulés et cinq écrans ; il n’est pas une spécification à reproduire. Le code actuel utilise le règlement à l’agence et le test existant vérifie que l’ancien endpoint de démonstration répond 410. Le rapport Carbone concerne principalement la gestion ; ses résultats navigateur ne constituent pas une validation du site public ou de cette proposition.

## 1. Audit UX du parcours actuel

Audit par lecture du code et des styles, sans session client réelle, mesure de conversion ni nouvelle recette visuelle. Les conséquences UX ci-dessous sont des risques déduits de la structure ; les débordements et comportements clavier devront être vérifiés sur appareils. Les améliorations responsive déjà présentes sont à conserver.

### Navigation commune

- `components/site-shell.tsx` : navigation desktop et menu déroulant mobile ; le CTA de réservation de l’en-tête disparaît à 600 px. Le catalogue, le formulaire et le contact ne restent pas accessibles au pouce après défilement.
- En-tête fixe de 72/88 px, footer développé et multiples CTA identiques : beaucoup de chrome pour les petites hauteurs. Pas de navigation basse publique ; celle de Carbone appartient à la gestion et ne doit pas être importée avec ses permissions.
- Les styles publics sont correctement isolés par `.public-surface`, mais les variables `:root` et le layout racine sont partagés. Une nouvelle coque doit préserver `/gestion` et `/agency` sans changer leurs fichiers.
- `SiteProvider` fournit déjà FR/EN/AR et `dir="rtl"`. Les textes sont néanmoins répartis entre `lib/i18n.ts`, `components/ui-copy.ts`, CMS et chaînes françaises en dur. Un changement de langue ne traduit pas toute l’expérience.

### Accueil — `/`

Source : `HomePage` dans `components/public-pages.tsx`, `SearchForm` dans `components/shared.tsx`.

- Grand héros et deux sorties concurrentes (« découvrir » et WhatsApp), puis recherche, sélection, catégories, bénéfices, étapes, services, avis éventuels, FAQ et contact. Sur téléphone, le choix opérationnel arrive dans une longue page éditoriale.
- La recherche demande lieu, départ et retour avant d’ouvrir le catalogue. Les champs `datetime-local` mêlent date et heure ; la règle des trois jours est surtout découverte en cas d’erreur.
- Modifier le départ peut ajuster automatiquement le retour minimum. Cet ajustement doit être annoncé afin d’éviter qu’un client pense avoir conservé sa date initiale.
- L’adresse de livraison apparaît seulement après sélection du lieu. Les dates/lieux sont conservés, mais pas cette adresse : revenir après rechargement peut exiger une nouvelle saisie, ce qui est cohérent avec la confidentialité et doit être expliqué.
- Mentions « tarifs de démonstration » dans les cartes/sections et texte Services « une journée » contredisent le catalogue opérationnel et le minimum trois jours.
- Conserver : recherche réutilisable, catégories avec liens directs, FAQ indiquant qu’une demande ne confirme rien, coordonnées de l’agence issues du contenu existant.

### Catalogue — `/vehicules`

Source : `CataloguePage`, `VehicleCard`, `app/ui/catalogue.css`.

- Recherche, tri, filtres et disponibilité existent. Sur mobile les filtres sont un panneau latéral pleine hauteur, pas une bottom sheet. Le piège de focus, Échap, restauration du focus et le backdrop existent déjà.
- Le panneau modifie immédiatement la liste, mais ne présente pas d’action « Voir les résultats » ni de résumé compact des filtres actifs. Le client doit refermer pour comprendre l’effet de ses choix.
- Les véhicules indisponibles sont retirés de la liste. Un résultat vide peut venir des dates ou des filtres ; le message unique n’explique pas la différence. Réinitialiser les filtres ne change pas les dates.
- L’état `availability=null` ne distingue pas absence de dates, chargement et erreur réseau. Aucun succès de disponibilité ne doit être déduit de cette valeur.
- Les dates retenues ne sont pas visibles/modifiables directement dans la toolbar. Il faut repartir vers la recherche ou le formulaire pour corriger un trajet.
- Cartes avec deux CTA, tarifs journaliers et métadonnées petites (environ 9–12 px dans les styles). La comparaison est coûteuse ; l’indication de disponibilité reste générique même après filtrage.
- Le provider garde un catalogue éditorial de secours si `/api/vehicles` échoue. Risque de présentation de tarifs anciens : afficher une estimation et laisser le serveur contrôler, sans transformer ce secours en disponibilité confirmée.
- Les filtres sont en état React local ; retour de fiche ou rechargement peut perdre les choix. Préserver les filtres non personnels via paramètres d’URL si nécessaire, sans coordonnées client ni jeton.

### Fiche véhicule — `/vehicules/[slug]`

Source : `VehicleDetailPage`, `app/vehicules/[slug]/page.tsx`, `app/ui/vehicle.css`.

- Galerie, caractéristiques, conditions, options, bloc prix, similaires et contact composent une fiche longue. Le titre arrive après la galerie ; les informations décisives sont dispersées.
- Une barre mobile fixe existe déjà, mais affiche le tarif journalier, tandis que le bloc latéral affiche aussi l’estimation du trajet et la franchise. Deux repères de prix différents rendent le coût global difficile à lire.
- Pas de modification locale des dates. Une période indisponible désactive l’action sans offrir de correction immédiate dans la fiche.
- `estimate()` peut calculer une durée positive inférieure au minimum ; l’estimation de fiche ne constitue donc pas une validation du trajet. Utiliser `validateTrip` avant de présenter un total comme exploitable.
- WhatsApp ouvre déjà un message prérempli sans réservation. Son texte de fiche est français en dur ; il faut le traduire sans changer ce comportement.
- Conserver : galerie tactile avec inversion RTL, dialog d’agrandissement, caractéristiques réelles, franchise séparée et route profonde existante.

### Réservation — `/reservation?vehicle=…`

Source : `components/booking-page.tsx`, `app/ui/booking.css`.

- Cinq écrans : véhicule/dates/lieux, options/coordonnées, récapitulatif, « Paiement », résultat. Options et coordonnées sur le même écran allongent la saisie ; le récapitulatif est répété dans l’écran suivant.
- L’écran « Paiement » propose un paiement en ligne désactivé, le règlement à l’agence et une simple demande WhatsApp. Il entretient l’idée qu’un paiement est attendu dans le site alors que le CTA actif envoie une demande.
- Sur petit écran, les cinq libellés de progression descendent jusqu’à 8 px. Les boutons de suite sont au bas du panneau, loin des champs en cours.
- Une barre de résumé collante existe en haut sur mobile, mais masque durée, détail et note de franchise ; elle occupe aussi de la hauteur sous l’en-tête. La nouvelle barre doit améliorer ce dispositif, pas ajouter une troisième zone fixe.
- Les erreurs de validation sont affichées globalement en bas. Il manque une association explicite erreur/champ et un focus sur le premier champ invalide.
- Le résultat dit correctement « Demande envoyée » et « Aucun paiement enregistré ». Le lien contrat est cependant affiché immédiatement avec une explication française en dur ; il peut mener à un document pas encore disponible avant confirmation.
- Le total du résultat est affiché depuis l’estimation locale ; ne pas le présenter comme tarif contractuel ou comme un montant supplémentaire encaissé. La réponse actuelle ne fournit pas nécessairement un devis complet serveur : aucune nouvelle API de devis n’est présumée.
- L’état React garde les coordonnées en mémoire ; `sessionStorage` ne garde que dates et identifiants de lieux pour le trajet. Préserver cette limite. Le retour d’étape conserve les champs ; un rechargement doit effacer coordonnées, adresse, vol, commentaire et jetons.
- Conserver : `estimate`, `validateTrip`, `validateClient`, contrôle de disponibilité, refus serveur, bouton désactivé pendant soumission et réutilisation du checkout existant. Ne pas refaire la logique de retry.

### Contrat — `/reservation/contrat?reservation=…&token=…`

Source : `components/contract-signing.tsx`, `app/reservation/contrat/page.tsx`, `app/ui/documents.css`.

- La page est un document long : données, iframe PDF, conditions complètes, signature agence, nom, canvas, consentement, action. La lecture et l’action de signature sont difficiles à distinguer sur téléphone.
- L’iframe reste une surface PDF de 360–600 px de haut selon la largeur ; interaction tactile, zoom PDF et défilement de page peuvent se concurrencer. Le lien « Ouvrir le contrat complet » existe : en faire une action principale de lecture sur mobile.
- La majorité des libellés et erreurs de secours sont en français en dur. Le consentement vient de `lib/contract-types.ts`, et certaines désignations de `lib/contract-details.ts` : leur traduction normative n’est pas un simple changement de présentation autorisé.
- Canvas, annulation du dernier trait, effacement, nom et consentement existent. Les états disabled, hash transmis et contenu signé doivent rester strictement inchangés. L’accessibilité d’une signature exclusivement dessinée demande une décision séparée si une alternative implique le backend.
- Le lien est une capacité d’accès privée, pas un compte client. Pas de stockage, historique de dossiers, capture analytique de l’URL ou affichage de jeton dans la coque.
- La page contrat a déjà `referrer: no-referrer` et la lecture API `cache: no-store`. La PWA doit renforcer la séparation par absence de cache SW, sans remplacer les protections serveur.

### Reçu — `/reservation/recu?reservation=…&token=…`

Source : `app/reservation/recu/page.tsx`, `app/ui/documents.css`.

- Le justificatif n’est accessible que si un paiement terminé existe ; sinon la page renvoie `notFound()`. La page 404 générique ne distingue pas lien invalide et absence de paiement. Ne pas créer un faux reçu après la demande.
- Le reçu est français, avec dates explicitement en `Africa/Casablanca`. Le total, net payé et solde sont calculés dans cette page serveur : toute refonte doit conserver les lectures et expressions métier à l’identique.
- La sélection existante ne filtre pas les marqueurs de simulation dans tous les cas. C’est un sujet backend/comptabilité à signaler, pas à corriger dans le redesign public. La PR #23 doit être relue séparément ; sa base n’est pas celle de ce plan.
- Télécharger le PDF et signer le contrat sont deux actions rapprochées. Le libellé « signer » reste présent quel que soit le statut du contrat connu par cette page : proposer un lien neutre « Consulter le contrat », sans inventer son état.
- Le reçu de paiement et le contrat signé sont des documents distincts ; une demande envoyée n’est ni l’un ni l’autre. Préserver cette séparation dans le résultat, les liens et les titres.

## 2. Architecture d’écrans proposée

### App shell public

- Quatre destinations mobiles : **Accueil** `/`, **Véhicules** `/vehicules`, **Ma demande** `/reservation`, **Contact** `/contact`. « Ma demande » ouvre le formulaire en cours, pas une liste de réservations privées. Services, À propos et pages légales restent accessibles depuis Contact/footer.
- Tab bar avec icône + libellé, état actif et `aria-current="page"` ; ce sont des liens de navigation, pas des tabs ARIA de panneaux. État actif Véhicules pour une fiche ; Ma demande pour réservation/contrat/reçu. Masquer la navigation basse pendant le geste de signature si elle gêne, en conservant une sortie explicite.
- Mobile 320–767 px : header compact avec marque/langue et retour contextuel sur fiche/document ; barre basse d’environ 64 px + safe area. Tablette : même parcours, densité adaptée. À partir de 1024 px : navigation en haut, contenu centré et résumé latéral ; aucun écran desktop artificiellement étroit.
- Budget de zones fixes : tab bar en bas, barre prix/actions juste au-dessus, contenu avec padding correspondant et `scroll-padding`. Une seule source d’action par écran. Avec clavier virtuel, garder le champ visible ; adapter/replier le résumé plutôt que couvrir la saisie. Tester en paysage et avec agrandissement du texte.
- Rester dans les routes existantes : liens profonds, historique du navigateur et bouton Retour fonctionnels. Changer d’onglet pendant un formulaire rempli affiche une confirmation de sortie si les coordonnées risquent d’être perdues. Aucun nouveau compte client.
- Isoler dans `PublicSurface`, `SiteHeader` et `SiteFooter` par route, ainsi que dans les styles publics ; aucun changement de structure de `/gestion` ou `/agency`, aucun changement de `proxy.ts`.

### Accueil, catalogue et fiche

- Accueil : titre court, accès « Choisir une voiture », recherche compacte dates avec aide minimum trois jours ; lieux avancés dans le wizard. Garder les contenus CMS, réduire les répétitions et hiérarchiser contact comme aide.
- Catalogue : période retenue éditable dans une sheet dédiée, recherche, bouton filtres avec compteur, puces actives, tri et nombre de résultats annoncé. Une colonne à 320 px ; deux lorsque la largeur utile le permet ; trois sur desktop.
- Bottom sheet filtres : brouillon local des filtres, « Réinitialiser » et « Voir N véhicules » ; fermeture sans appliquer conserve la sélection précédente. Utiliser les catégories et valeurs existantes. Dialog nommé, focus piégé/restauré, fermeture explicite/Échap, fond inerte, hauteur maximale `dvh`, défilement interne et safe area. Aucun geste obligatoire.
- Distinguer zéro résultat de filtres et disponibilité inconnue/erreur ; ne pas promettre disponible en cas de panne. Si le hook existant ne fournit pas assez d’état, gérer seulement l’état de présentation dans un composant public avec les services actuels. Toute modification nécessaire dans `lib/` hors i18n imposerait un arrêt.
- Fiche : nom/prix/attributs essentiels en premier, galerie et détails ensuite ; conditions et franchise visibles avant l’action. Bouton de modification des dates, prix trajet estimé si dates valides, sinon tarif par jour. WhatsApp secondaire et clairement sans création de réservation.

### Wizard de réservation : quatre étapes + résultat

Les quatre étapes concernent la saisie ; le résultat n’est pas une cinquième étape à remplir. Aucun écran de paiement en ligne.

| Étape | Contenu | Validation et continuité |
| --- | --- | --- |
| 1. Véhicule & dates | Véhicule présélectionné depuis la fiche, départ/retour avec heures, minimum trois jours, disponibilité | Réutiliser les validations existantes. Comme `validateTrip` vérifie aussi l’adresse de livraison, une validation complète ne peut pas être déplacée aveuglément ici : valider la durée avec cette fonction sur un contexte neutre de lieux pour ce passage uniquement ; valider le vrai trajet à l’étape 2 et avant envoi. Ne jamais modifier le payload réel avec ce contexte neutre. |
| 2. Options & lieux | Lieux de départ/retour, adresse conditionnelle, options avec tarif/unité, règle des permis | `validateTrip` sur les valeurs réelles ; aucune option nouvellement calculée. Aide sur les frais et franchise distincte. Numéro de vol conditionnel reporté à l’étape 3. |
| 3. Coordonnées | Nom, téléphone, email facultatif, vol si aéroport, commentaire facultatif | `validateClient` inchangé ; labels persistants, autocomplete/inputMode adaptés, erreurs locales reliées aux champs. Coordonnées seulement en mémoire. |
| 4. Récapitulatif | Véhicule, dates/heures, lieux, options, coordonnées, durée, location, réduction, frais, franchise séparée, conditions | Liens « Modifier » vers les étapes précédentes ; revalidation complète avant envoi. CTA « Envoyer la demande », mention « Règlement à l’agence ». WhatsApp et copie secondaires, jamais présentés comme un enregistrement. |

- Le déplacement des champs doit être couvert par les tests existants et une vérification ciblée : retour entre étapes, changement des dates/lieux invalidant le récapitulatif, livraison sans adresse, date passée, durée <3 jours, demande rejetée par le serveur.
- Le passage d’une étape gère le focus et annonce « Étape X sur 4 ». Retour conserve les valeurs en mémoire. Indicateur compact lisible, retour vers étapes déjà remplies seulement, aucun saut permettant de contourner les contrôles.
- La soumission utilise exactement `createReservation` et son contrat actuel (`pay_later`, `paymentMode`, `termsAccepted`, `customer`, etc.). Conserver les champs techniques même s’ils ne sont plus exposés comme choix de paiement. Aucun POST durant les trois premières étapes.
- Le succès de l’envoi utilise la référence renvoyée et affiche **Demande envoyée — confirmation de l’agence en attente**, **Aucun paiement enregistré** et les prochaines actions de contact. Ne pas déduire « confirmée » du clic, de WhatsApp ou d’un écran vert.
- Afficher « Confirmée », « Contrat à signer » et « Signé » uniquement depuis une information serveur existante explicitement disponible. Sans endpoint public de suivi autorisé, aucun dashboard de statut ni actualisation fictive ; renvoyer vers le lien communiqué par l’agence.
- Le changement de langue conserve la saisie en mémoire mais ne modifie ni les conditions signées ni les valeurs techniques transmises.

### Barre de prix collante

- Présentation de données issues exclusivement de `estimate()` / `money()` ; prix journalier avant dates valides, total estimatif ensuite, détail ouvrable et durée lisible. Ne jamais recoder jours, arrondis, réductions, frais, franchise ou acompte.
- Franchise affichée séparément du coût de location et du règlement ; ne pas l’additionner dans un nouveau « total à payer ».
- Mobile : estimation + action de l’étape, détail dans une sheet ; desktop : résumé latéral collant avec détail complet. La modification des valeurs invalide le récapitulatif/check-out selon le fonctionnement actuel.
- Le serveur fait autorité lors de l’envoi. Ne pas promettre un devis serveur en temps réel sans API existante. Toute nouvelle exigence de devis ou de calcul serveur constitue une dépendance hors périmètre.

## 3. Composants et chemins envisagés

Ce tableau est une proposition pour les lots futurs, pas une liste de fichiers modifiés par cette tâche.

| Chemin | Action proposée | Limite |
| --- | --- | --- |
| `components/site-shell.tsx` | Adapter header/footer et intégrer coque publique conditionnelle | Conserver surfaces de gestion/agence ; ne pas modifier le layout global pour ses usages privés. |
| `components/client/app-shell.tsx`, `tab-bar.tsx` | Créer structure/onglets et navigation contextuelle | Routes publiques uniquement ; pas de comptes ni données de dossiers. |
| `components/client/bottom-sheet.tsx`, `filter-sheet.tsx`, `trip-sheet.tsx` | Créer primitives accessibles et contenus catalogue/dates | Réutiliser les services et filtres existants. |
| `components/client/price-bar.tsx`, `price-breakdown.tsx`, `status-notice.tsx` | Créer prix/actions et états explicites | Reçoivent des données ; aucune règle métier ni inférence de confirmation. |
| `components/public-pages.tsx` | Adapter accueil/catalogue/fiche et raccorder les nouveaux composants | Garder sources de véhicules, contenu CMS et disponibilité. |
| `components/shared.tsx` | Adapter carte véhicule, recherche et CTA | Pas de réécriture des calculs ou validations importés. |
| `components/booking-page.tsx` | Garder orchestration métier, passer la présentation à quatre étapes | Handlers, payloads, fingerprint, états/retry et refus serveur conservés. |
| `components/client/booking-progress.tsx`, `booking-trip-step.tsx`, `booking-options-step.tsx`, `booking-contact-step.tsx`, `booking-review-step.tsx` | Créer vues contrôlées par `BookingPage` | Ni API propre ni persistance du client. |
| `components/client/request-result.tsx`, `document-actions.tsx`, `receipt-view.tsx` | Créer résultat et présentation de documents | Valeurs serveur immuables ; aucun chargement de dossier depuis la tab bar. |
| `components/contract-signing.tsx`, `licence-guidance.tsx` | Adapter présentation, traductions UI et contrôles tactiles | Ne pas changer consentement canonique, validation du permis, hash/signature ou POST. |
| `components/info-pages.tsx` | Adapter Contact/Services/pages légales au shell | Texte Services compatible minimum trois jours ; aucune prétendue validation légale. |
| `app/page.tsx`, `app/vehicules/page.tsx`, `app/vehicules/[slug]/page.tsx`, `app/vehicules/loading.tsx` | Raccordements publics et metadata sans mentions de démonstration | Conserver routes et chargement serveur. |
| `app/reservation/page.tsx`, `app/reservation/contrat/page.tsx`, `app/reservation/recu/page.tsx`, `app/not-found.tsx` | Présentation/metadata/états publics | Reçu : ne déplacer que le JSX vers une vue ; ne toucher ni requêtes ni agrégats. |
| `app/ui/design.css`, `shell.css`, `home.css`, `catalogue.css`, `vehicle.css`, `booking.css`, `documents.css`, `secondary.css` | Adapter styles existants, déjà importés | Tokens nouveaux sous `.public-surface`, pas de refonte des variables globales. |
| `lib/i18n.ts` | Ajouter clés `client*` FR/EN/AR pour chaque nouvelle chaîne, état et aria-label | Pas de nouvelle bibliothèque métier ; pas de suppression/renommage des clés utilisées ailleurs. Remplacer les usages publics des textes anciens par ces clés. |
| `components/site-provider.tsx` | Éventuellement ajouter états de présentation non persistés, gestion d’indisponibilité du stockage | Maintenir whitelist dates/lieux ; pas de coordonnées/adresse/jeton en stockage. Locale existante = préférence UI, aucune nouvelle donnée personnelle. |
| `app/manifest.ts`, `public/pwa/icon-192.png`, `icon-512.png`, `maskable-512.png`, `apple-touch-icon.png` | Créer metadata PWA et icônes | Pas de config de déploiement ni de layout privé. |
| `components/client/pwa-registration.tsx`, `install-help.tsx`, `network-notice.tsx`, `public/sw.js` | Créer enregistrement/installation/état réseau et SW limité | Intégration seulement depuis coque publique ; exclusions strictes décrites ci-dessous. |

Fichiers protégés : `app/gestion/**`, `app/api/**`, `supabase/**`, `lib/rental.ts`, les autres règles/services métier `lib/**`, `types/database.types.ts`, `proxy.ts` et toute configuration de déploiement. Les lire n’autorise pas à les modifier. Le layout racine et les polices sont partagés : privilégier les points d’extension publics existants ; arrêter si un changement global nécessaire affecte la gestion.

## 4. Design tokens proposés

Continuité avec les polices locales et le rouge/noir/blanc existants ; fond clair privilégié pour comparer et remplir, noir pour navigation/accents. Les valeurs proposées ne sont pas une certification de contraste.

| Famille | Proposition |
| --- | --- |
| Marque | `--client-primary: #D91E2A`, hover `#A8141E`, texte sur primaire `#FFFFFF` ; réutiliser les couleurs UI actuelles. |
| Surfaces | Fond `#F5F5F7`, carte `#FFFFFF`, chrome `#0B0B0D`, texte fort `#0B0B0D`, secondaire `#626976`. |
| États | Succès texte `#15803D` sur `#EDF8F0`, avertissement `#795712` sur `#FFF8EB`, erreur `#9F1239` sur `#FFF1F5` ; toujours icône + texte. |
| Bordures/focus | Décor `#E4E5E9` ; contrôle interactif `#818896` si nécessaire pour son contraste ; focus visible 3 px `#A8141E`, décalage 3 px et variante claire sur fond sombre. |
| Rayons | Champ/bouton 12 px, carte 16 px, sheet 24 px sur coins supérieurs ; pilule uniquement badges courts. |
| Espacements | Échelle 4/8/12/16/24/32/48 px ; marges mobile 16 px, cartes 16–24 px ; réduire les sections actuelles de 64–100 px à 32–48 px sur téléphone. |
| Dimensions | Cible tactile minimum 44 × 44 px, champ/CTA 48–52 px, icônes 20–24 px ; layout sans largeur minimale dépassant 320 px. |
| Typographie | Corps/champs 16 px, secondaire 14 px, libellé tab 12 px ; titre mobile 28–32 px, section 20–24 px, prix 20–24 px. Pas de texte utile à 8–10 px. Inter 400/600 pour corps, Manrope 800 pour titres/prix ; Cairo 400/700 pour arabe. |
| Mouvement | 160–240 ms maximum pour feedback ; pas d’animation imposée. `prefers-reduced-motion` supprime translation, shimmer et scroll animé. |

Réutiliser `--font-body`, `--font-display`, `--font-arabic` et les WOFF2 déjà déclarés par `next/font/local` dans `app/layout.tsx`. Aucun CDN, téléchargement de police ou changement de dépendance. En arabe : Cairo, interlettrage normal, propriétés logiques (`inline/block`), flèches de parcours inversées ; numéros/téléphones/références isolés en LTR avec `bdi` si nécessaire. Conserver dates serveur Casablanca pour les documents ; ne pas recoder les conversions métier.

Contrastes à mesurer lors de l’implémentation : 4,5:1 pour texte courant, 3:1 pour grand texte et éléments non textuels concernés. Vérifier focus, erreurs, boutons disabled lisibles, zoom 200 %, reflow et traduction arabe longue.

## 5. Plan PWA prudent

### Manifest, icônes et installation

- `app/manifest.ts` : `id: /`, `name: BTM DRIVE`, `short_name: BTM DRIVE`, `start_url: /`, `scope: /`, `display: standalone`, couleurs alignées aux tokens et icônes 192/512 + maskable. Aucun token, paramètre client ou parcours privé dans `start_url`/shortcuts. Ne pas verrouiller l’orientation.
- L’icône de site SVG existe, mais ne remplace pas les icônes raster adaptées au launcher ; logo lisible et marge de sécurité maskable. Apple touch icon et modalités d’exposition à vérifier sans changement global de configuration.
- L’installation complète nécessite HTTPS et une origine de recette stable. Vérifier la découverte automatique du manifest par Next et les exigences des navigateurs dans le lot PWA ; ne pas les annoncer comme déjà satisfaites.
- Invite discrète après usage, jamais avant un formulaire ou pendant signature ; afficher le bouton seulement si l’événement d’installation existe. iOS : aide « Ajouter à l’écran d’accueil » traduite ; application utilisable sans installation. Aucun compte, push, analytics ni permission supplémentaire.

### Service worker : liste blanche, aucun cache métier

- `public/sw.js`, enregistrement depuis un composant du shell public. Son scope racine recouvre techniquement aussi la gestion : **une condition d’enregistrement frontend ne suffit pas à l’exclure**. Chaque traitement `fetch` doit appliquer la liste blanche avant tout `respondWith` ou écriture Cache Storage.
- Par défaut, laisser le réseau traiter toutes les requêtes. Seuls assets GET publics, même origine et explicitement autorisés, sans query string, peuvent être cachés : icônes PWA et images locales statiques du dossier `public/fleet/`. Pour JS/CSS/fonts, autoriser seulement les chemins statiques versionnés connus du build après vérification ; ne pas utiliser un préfixe `/_next/` trop large.
- **Jamais de cache ni fallback SW** pour `/api/**`, `/reservation/**` (formulaire, contrat et reçu), `/gestion/**`, `/agency/**`, URL contenant `token`/`reservation`, requêtes non GET, cross-origin, responses privées/no-store, téléchargements PDF, redirections d’accès ou erreur. Exclure aussi les réponses React Server Components/prefetch et `_rsc`, les navigations HTML et `/_next/image` dans cette première version.
- Aucun cache de catalogue API, disponibilité, contenu personnel, signature ou POST. Aucun IndexedDB, background sync, file d’envoi hors ligne ou promesse d’envoi ultérieur. WhatsApp nécessite son propre accès réseau et ne constitue pas une demande enregistrée.
- Une tab déjà ouverte peut annoncer l’absence de réseau avec `network-notice.tsx` via des clés i18n ; le serveur reste le contrôle final. Ne pas effacer la saisie en mémoire, ne pas afficher un succès et ne pas auto-réessayer un POST.
- **Hors connexion initial : la V1 ne garantit pas l’ouverture des pages HTML.** Elle optimise certains assets et propose l’installation, sans cache de navigation. Un vrai accueil hors ligne multilingue exige un shell statique construit et audité, distinct des pages dynamiques ; décider de ce besoin avant d’ajouter un fallback.
- Cache nommé/versionné, borne sur nombre d’assets, nettoyage uniquement des anciens caches `btm-client-*`. Ne pas supprimer les caches appartenant à d’autres applications. Pas de `skipWaiting`/rechargement forcé pendant un formulaire ou une signature ; proposer l’actualisation lorsque l’utilisateur a quitté le parcours sensible.
- Vérifier HTTP du SW (type MIME, URL, non-redirection, mise à jour) sans modifier la configuration de déploiement. Si des headers de plateforme doivent changer, arrêter le lot et demander une décision documentée.

Recette PWA future : installation Android/iOS selon navigateur, lancement standalone, retour depuis WhatsApp/PDF, mises à jour en attente, network-offline, inspection Cache Storage après contrat/reçu/gestion, recherche de jetons dans caches, absence de POST après reconnexion. Utiliser des fixtures isolées ; ne pas ouvrir TEST WEDN pour ces essais.

## 6. Découpage en lots

Un lot revu avant le suivant ; aucun lot n’autorise fusion/push vers `main`. La branche reste `redesign-client-webapp`. Ne pas intégrer automatiquement les changements de sécurité #23 dans cette refonte.

| Lot | Livrable | Critères et dépendances |
| --- | --- | --- |
| a. Tokens + app shell | Tokens publics, header compact, navigation basse, adaptation desktop, clés FR/EN/AR | 320 px, safe area, clavier, focus/skip link, RTL ; aucun effet sur gestion/agence. Décider les quatre destinations et la navigation pendant documents. |
| b. Accueil + catalogue | Accueil orienté choix, cartes simplifiées, dates visibles, bottom sheet filtres, états réseau/résultats | Pas de disponibilité inventée ; conservation des filtres ; fermeture/focus de sheet ; contenu CMS conservé, textes de démonstration retirés des usages publics. |
| c. Fiche véhicule | Hiérarchie, galerie conservée, modification dates, barre prix/actions unique | Tarif vs estimation vs franchise séparés ; disponibilité/date invalides ; boutons tactiles et RTL ; conditions visibles avant demande. |
| d. Wizard réservation | Quatre étapes, erreurs par champ, récapitulatif modifiable, envoi agence, résultat distinct | Payload et logique métier inchangés ; trois jours/24 h, lieux/adresse, options, refus, retry et zéro POST WhatsApp ; zéro stockage de données personnelles. |
| e. Contrat/reçu | Lecture mobile, actions PDF, traduction de l’interface, signature conservée | Documents et chiffres inchangés ; consentement canonique à conserver ; pas de reçu sans paiement ; arrêter si une correction de statut/comptabilité/API devient nécessaire. |
| f. PWA | Manifest/icônes, installation progressive, SW sur assets permis | Après stabilisation des routes/actions ; caches sensibles vides, aucun POST hors ligne, mise à jour sans perte de saisie ; décision explicite si vrai shell hors ligne requis. |

À chaque lot d’implémentation : lint, TypeScript, tests applicatifs existants ; contrôles navigateur ciblés FR/EN/AR à 320/360/390/430 px et desktop 1440 px, portrait/paysage, clavier/reduced motion. Étendre les tests seulement aux risques réels introduits. Les suites SQL/Auth doivent être exécutées sur environnement Docker local quand nécessaires ; les contrôles visuels ne les remplacent pas.

## 7. Risques et décisions à prendre

| Décision | Proposition | Pourquoi la décision est utile |
| --- | --- | --- |
| Destinations de la tab bar | Accueil, Véhicules, Ma demande, Contact | Confirmer que « Ma demande » est un formulaire, pas un espace de suivi client nécessitant des API. |
| Paiement visible | Supprimer l’écran dédié et le choix en ligne désactivé ; règlement agence au récapitulatif | Réduire la confusion sans supprimer les champs techniques du contrat API. |
| Traduction des documents | Traduire l’interface FR/EN/AR, conserver document/PDF/consentement canonique existants | Traduire les clauses signées ou modifier `contractConsent` implique une validation juridique et des fichiers métier interdits. Arrêter cette partie si ces changements sont exigés. |
| Accès au contrat après demande | Message « disponible après confirmation » et liens personnels existants | Ne pas inventer un suivi ni l’état du contrat sans donnée serveur ; décider de la présentation du lien anticipé. |
| PWA hors connexion | Installation + cache d’assets seulement dans la V1 | Un vrai catalogue ou formulaire hors ligne expose aux données périmées et aux doublons ; le shell HTML statique nécessite une étude distincte. |
| Sortie/rechargement du wizard | Retour interne conserve les champs, sortie avertit, rechargement efface les données personnelles | Compromis explicite entre confort et interdiction de stockage client. Ne pas persister l’adresse de livraison. |
| Signature accessible | Conserver dessin + contrôles actuels, documenter la limite | Une alternative au dessin ne peut pas être inventée comme texte saisi si le backend ne l’accepte pas. |
| Textes CMS et traduction | Ajouter clés i18n, remplacer uniquement usages publics ; faire relire FR/EN/AR | `contentText()` donne priorité au CMS. Un override ancien peut réintroduire des termes incorrects ; aucun changement CMS réel pendant le redesign. |
| Comptabilité du reçu | Présentation seule, revue séparée par responsable backend | La lecture révèle des agrégats et marqueurs historiques à examiner. Ne pas masquer un défaut comptable avec du CSS ou changer les calculs dans ce lot. |
| Origine de recette PWA | Choisir une URL HTTPS stable autorisée | Aliases temporaires/protection Vercel peuvent gêner installation et update ; pas de modification de déploiement sans décision. |

Autres risques : dates `datetime-local` dépendantes du fuseau du terminal (ne pas recoder la conversion), prix catalogue éditorial de secours, perte de focus lors de changement d’étape, double barre basse, chevauchement clavier, glissement RTL, conflits de styles partagés, tokens privés dans historique/logs réseau. Tous demandent des vérifications ciblées ; aucun nouveau tracking ou stockage n’est proposé.

### Vérifications réellement exécutées pour ce plan

- `npm run lint` : code de sortie 0, zéro erreur, deux avertissements préexistants (`setMode` dans `components/booking-page.tsx`, `locale` dans `components/info-pages.tsx`). Aucun autofix.
- `node node_modules/typescript/bin/tsc --noEmit --incremental false` : code de sortie 0. Mode sans émission ni mise à jour de `tsbuildinfo`.
- `npm test` (`test:contracts`, `tsx --test tests/*.test.ts`) : **56 tests réussis, zéro échec**. Tests isolés, aucune réservation distante créée.
- Non exécutés pour cette tâche documentaire : build, suites navigateur, axe/mesures de contraste, recette mobile réelle, installation PWA, tests SW/hors ligne, suites signatures/opérations/partenaires étendues. Rien de cela n’est déclaré validé.
- `test:db` et `test:team` non exécutés ici : Docker/Podman et stack Supabase locale indisponibles dans l’environnement ; leurs tentatives précédentes sur le correctif sécurité avaient échoué avant assertions. Aucun résultat Docker de cette branche n’est revendiqué.
- Seul nouveau fichier de travail : `docs/redesign-client-plan.md`. Le dossier non suivi `output/` était présent avant cette tâche et n’a pas été modifié par le plan. Aucune modification applicative, migration, configuration, fusion, publication ou donnée réelle.

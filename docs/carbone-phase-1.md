# Carbone — coque et tableau de bord

Branche : `redesign-gestion-carbone`. Base : `ed08685`, incluant le correctif `c00f314` et le redesign public/permis. Checkout indépendant : les modifications préexistantes de `btm-location` sont conservées. Première proposition, arrêt avant les autres écrans pour validation visuelle.

## Audit rapide

- À remplacer : surfaces, palette, classes et grille de présentation de la coque et de l’accueil.
- À remplacer : menu monolithique et navigation mobile par panneau latéral.
- À conserver : chaque route et libellé de menu ; groupes visuels Exploitation, Finances, Parc, Administration.
- À conserver : filtrage propriétaire/réceptionniste/CMS, session, activation, redirections et déconnexion.
- À conserver : appels de services, calculs et tri des réservations récentes.
- À conserver : priorités et rafraîchissement des alertes toutes les 60 secondes.
- À conserver : vérification puis création, encaissements réels, franchise séparée et validations serveur.
- À conserver : verrouillage des contrats/constats/factures et téléchargement/impression.

## Présentation livrée

**Fondation.** Variables CSS sombres et claires, Inter et Manrope existantes, chiffres tabulaires, accents rouges et champagne, statuts avec texte et icône, focus visible et réduction des mouvements. `--cb-muted` utilise un gris plus clair que #71717A pour assurer la lisibilité des petits textes ; la couleur neutre de statut reste #71717A avec une couleur de texte adaptée. Les styles sont limités à la gestion. Les anciens styles des écrans restant à refaire sont conservés jusqu’à leur étape.

Bibliothèque : Button, Input, Select, Textarea, Checkbox, Switch, Badge, Card, StatCard, Table, Drawer, BottomSheet, Modal, Toast, Tabs, EmptyState, Skeleton, Alert, Stepper, Pagination, CommandPalette, Avatar, BottomNav et FloatingActionButton. Les dialogues natifs assurent confinement et restitution du focus, arrière-plan inerte et fermeture par Échap. Aucun paquet ajouté.

**Coque desktop.** Menu regroupé, actif avec liseré rouge, mode réduit mémorisé et infobulles natives. En-tête fixe, fil d’Ariane, recherche de pages autorisées par Ctrl/Cmd+K, réservation via le composant existant, cloche et profil. Thème mémorisé dans le navigateur. Les compteurs utilisent exclusivement les réponses que le module d’alertes charge déjà ; aucun nouvel endpoint ni requête supplémentaire. Les compteurs inconnus restent masqués.

**Version mobile de la coque.** Navigation du bas Accueil/Réservations/Planning/Paiements/Plus. Plus ouvre les mêmes menus autorisés. Bouton Nouvelle réservation dans un espace réservé au-dessus de la barre ; contenu défilant séparément, jamais placé sous ce bouton. En-tête compact, safe areas et cibles de 44 px. Le tiroir réutilise `AdminReservationCreate`, ses props et sa validation existante ; aucune modification des champs ou du formulaire source.

**Tableau de bord desktop.** Quatre indicateurs existants, raccourcis, réservations récentes et cinq priorités. Aucun indicateur inventé, graphique artificiel ou estimation supplémentaire. États chargement, vide et erreur explicites. Le solde est calculé exactement comme avant.

**Version mobile du tableau de bord.** Priorités avant les chiffres ; indicateurs sur une colonne à 360 px et deux à partir de 390 px. Les réservations deviennent des cartes avec les mêmes référence, client, véhicule, départ, statut et solde. Les raccourcis sont tactiles. Aucun tableau horizontal sur téléphone.

**Impression.** Le composant et la route d’impression sont conservés. Papier blanc, texte noir, en-tête agence conservé, navigation et boutons masqués en impression, même en thème sombre.

## Validation

- Build production webpack et TypeScript : réussis.
- Lint du projet et lint ciblé des composants modifiés : aucune erreur. Avertissements préexistants : setMode, locale, StaffClient et StaffPayment non utilisés.
- 54 tests unitaires/contrats : réussis.
- Suites existantes opérations, signatures et partenaires : réussies, avec stockage de test isolé.
- QA navigateur des composants réels : 360, 390, 430, 768 portrait, 1024 × 768 paysage et 1440 px, clair et sombre ; aucun débordement horizontal et aucune violation axe WCAG A/AA détectée sur les états couverts.
- Menus et palette comparés à la source de base : propriétaire, réceptionniste et CMS, sans différence d’accès.
- Mode clair et menu réduit mémorisés, fermeture clavier des panneaux, formulaire existant dans le tiroir, états vide/erreur/rempli et absence d’écriture vérifiés.
- Actualisation à 60 secondes : position de défilement du contenu mobile conservée.
- `OperationPrint` réel : impression contrôlée, document blanc/noir et sans navigation.
- Les tests Supabase SQL et Auth/team ne peuvent pas démarrer : Docker/Podman n’est pas installé. Aucune migration exécutée.
- Les vérifications navigateur remplacent les réponses HTTP par des données de test locales et les adaptateurs Next de navigation ; elles ne constituent pas une recette avec de vraies sessions Supabase. Les captures proposées affichent des collections vides : les zéros correspondent à ces réponses vides, pas aux données de l’agence.

Reproduction : `node scripts/carbone-preview.mjs` pour QA et captures ; `node scripts/carbone-preview.mjs --serve` pour l’aperçu sur `http://127.0.0.1:3116/gestion`. Artefacts locaux : `output/carbone/qa-results.json`, captures clair/sombre et `print-qa.pdf`.

## Fichiers de la phase

- `app/gestion/carbone.css` : tokens et styles de la nouvelle présentation, responsive et impression.
- `app/gestion/layout.tsx` : chargement de cette feuille, sans modifier les routes.
- `components/carbone/ui.tsx` : primitives et partage des compteurs de présentation.
- `components/admin-shell.tsx` : nouvelle coque ; services/session/droits préservés.
- `components/admin-views.tsx` : JSX du seul tableau de bord ; autres écrans et calculs inchangés.
- `components/agency-dashboard.tsx` : présentation compacte des alertes et partage de leurs compteurs existants ; tri, appels et intervalle préservés.
- `scripts/carbone-preview.mjs` : banc de QA isolé, aucune donnée réelle.
- `docs/carbone-phase-1.md` : audit, périmètre et limites.

## Logique et suites suivantes

`lib/`, `app/api/`, Route Handlers, migrations, types métier, calculs de prix/solde/franchise, noms des champs, services, droits et règles de verrouillage sont volontairement intacts. Aucun déploiement ou modification de TEST WEDN.

Les autres écrans ne sont pas refaits à cette étape et ne sont donc pas validés visuellement avec le réceptionniste : réservations (hors formulaire existant ouvert depuis la coque), paiements, planning, alertes complètes, véhicules, clients, franchise, opérations et pages propriétaire. Les vrais parcours avec une session réceptionniste restent à vérifier dans un environnement Auth disponible.

Après validation : réservations, paiements, planning, alertes, véhicules, clients, franchise, modules opérationnels, puis pages propriétaire, dans l’ordre demandé.

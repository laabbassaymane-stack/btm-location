# Archive administrative

La page `/gestion/sauvegardes` permet au propriétaire actif de télécharger une archive JSON privée et en lecture seule des principales données Supabase de l’agence.

Elle contient les véhicules, les coordonnées clients minimales, les réservations, les paiements de location, les mouvements de franchise assurance, les corrections/remboursements et l’historique d’audit avec snapshots filtrés par listes blanches.

Les mots de passe, secrets d’authentification, jetons publics, clés techniques, requêtes idempotentes, numéros de pièces d’identité, permis, reçus figés et pièces privées sont explicitement exclus. L’API utilise la session du propriétaire et les politiques RLS existantes, lit chaque section par lots et ne réalise aucune écriture.

L’archive est destinée au contrôle et à la conservation administrative. Elle ne constitue pas une sauvegarde restaurable de l’ensemble du système et ne remplace pas les sauvegardes du fournisseur de base de données.

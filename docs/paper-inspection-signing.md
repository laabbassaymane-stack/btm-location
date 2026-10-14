# Signature papier des états des lieux

Le propriétaire et le réceptionniste utilisent le départ/retour déjà préparé automatiquement. Renseigner l'heure réelle, les kilomètres, le carburant, les observations et les éventuels frais ; enregistrer le brouillon, puis ajouter les photos du véhicule. Ces informations ne sont jamais inventées automatiquement.

Ouvrir / imprimer le constat enregistré. Le client vérifie les observations et les frais, puis signe avec un stylo dans la zone prévue. Joindre la copie complète de toutes les pages (PDF/JPEG/PNG, 3 Mo maximum) et confirmer qu'elle correspond à la version enregistrée. Le serveur ne peut pas vérifier visuellement une signature ni la complétude : le réceptionniste en atteste explicitement.

La registration valide le même dossier, sans ressaisie des observations ni signature sur écran. La copie privée, son empreinte SHA-256, l'auteur, l'heure et la version source sont enregistrés dans la même transaction que la validation. Une version devenue obsolète ou une validation concurrente est rejetée ; aucun fichier orphelin n'est enregistré. Aucun nouvel encaissement ou changement du statut de réservation n'est déclenché.

Les contrôles existants restent applicables : nom du locataire, photo du véhicule distincte de la copie signée, pas de retour validé avant le début de location, départ préalablement validé, dates/kilométrage cohérents. Constat validé et pièces sont figés. Remise/clôture acceptent le papier ou le numérique ; le papier exige une copie conservée dont l'empreinte est vérifiée. Les signatures numériques existantes restent compatibles.

Pas de migration Supabase : les métadonnées du document et le fichier utilisent les tables privées existantes du stockage documentaire. La copie n'est accessible qu'au personnel autorisé, jamais via le lien public du contrat.

# Notifications sélectionnées - BTM DRIVE

## Tableau de bord et page Alertes

Les notifications 1, 3, 4, 5, 6, 7, 8, 9, 11, 14 et 15 sont affichées dans `/gestion/alertes` et résumées dans le tableau de bord. Actualisation chaque minute lorsque la page est ouverte.

- Demandes : toutes les demandes encore en attente, jusqu’à confirmation ou annulation.
- Départs / retours : aujourd’hui et demain selon Africa/Casablanca. Aucun mouvement de dossier annulé ou terminé. Un état des lieux validé retire le rappel correspondant.
- Retard : uniquement une location en cours dépassant l’heure de retour, sans constat de retour validé.
- Solde : location et frais de retour validés restant à régler ; les paiements de démonstration ne comptent pas comme encaissement réel.
- Virements et décisions : réutilisation des compteurs complets de la page des notifications financières. Les détails restent sur cette page ; aucun doublon de décision ni nouvelle logique comptable. Les décisions propriétaire sont masquées pour le réceptionniste par la route existante.
- Franchise assurance : montant reçu/vérifié détenu inférieur au montant requis, pour les dossiers confirmés ou en location. Virements en attente exclus.
- Signature : contrat non signé pour les dossiers confirmés/en location.
- Assurance, visite technique, vignette : 30 jours avant l’échéance ou après dépassement. Les échéances doivent être renseignées dans Entretien et échéances.
- Autres entretiens : 7 jours avant la date ou 500 km avant le kilométrage prévu, à partir des relevés enregistrés.

Les règles existantes de documents/incidents/partenaires sont conservées. Les alertes sont une liste d’actions persistante, pas un historique de messages lus. Aucun e-mail ou SMS de rappel n’est envoyé à l’équipe.

## SMS de réservation confirmée (21)

Une nouvelle confirmation crée une entrée atomique dans Supabase. Pas de rattrapage des réservations déjà confirmées à l’installation. Un événement unique par réservation ; aucune nouvelle entrée lors de l’enregistrement répété du même statut. Si la transaction échoue, aucune entrée n’est créée.

À appliquer sur la base de recette :
- `20261005000000_fix_staff_confirmation_payment_reference.sql` si elle n’a pas été appliquée ;
- `20261006000000_reservation_confirmation_sms.sql`.

L’intégration fournisseur préparée est Twilio. Configuration serveur uniquement (Vercel / `.env.local`) :

```env
BTM_SMS_ENABLED=false
TWILIO_ACCOUNT_SID=AC...
TWILIO_AUTH_TOKEN=...
TWILIO_SMS_FROM=+...
CRON_SECRET=...
```

Conserver `BTM_SMS_ENABLED=false` tant que le compte, l’expéditeur et les destinations autorisées ne sont pas vérifiés. Passer à `true` après décision de l’agence et validation avec un numéro de test autorisé. Ne jamais transmettre les secrets dans le chat ni les committer. Le compte fournisseur doit pouvoir envoyer vers les pays concernés.

Les numéros marocains mobiles 06/07 de dix chiffres sont normalisés en +212 ; les numéros internationaux doivent porter leur indicatif (+ ou 00). Aucun numéro sans indicatif international ambigu n’est accepté.

Texte : BTM DRIVE, référence, confirmation, départ et retour aux heures de Casablanca. Aucun nom/contact/coût du partenaire, aucune pièce d’identité, aucun jeton de signature.

L’API administrative de confirmation déclenche un traitement après sa réponse. Une erreur de SMS ne revient pas sur la confirmation. Le propriétaire retrouve la file dans Alertes et peut lancer « Envoyer les confirmations en attente » après activation. Le réceptionniste n’a pas accès à cette file.

Pour assurer le traitement indépendant des visites, configurer un appel planifié GET vers `/api/cron/confirmation-sms` avec `Authorization: Bearer <CRON_SECRET>` (secret aléatoire d’au moins 32 caractères). Vérifier la fréquence et les capacités du service d’hébergement avant activation. Aucun planificateur externe ni abonnement n’a été créé pendant ce développement.

Chaque appel traite au plus 3 SMS ; revendication transactionnelle `FOR UPDATE SKIP LOCKED`. Une réponse réseau incertaine ou un traitement interrompu devient « Résultat à vérifier », sans renvoi automatique. Vérifier le fournisseur avant toute remise en file explicite par une future procédure. Les refus et numéros invalides sont visibles mais ne sont pas réessayés automatiquement.

« Accepté par le fournisseur » signifie que Twilio a accepté le message, pas qu’il a été livré. Le suivi de livraison par callback n’est pas implémenté ; consulter le fournisseur pour la livraison réelle.

Documentation fournisseur : https://www.twilio.com/docs/messaging/api/message-resource

## Validation

52 tests unitaires passent (dont rappels et SMS avec fournisseur simulé). La suite PostgreSQL vérifie les migrations, le rollback, l’unicité, l’exclusivité des claims, l’absence de renvoi après résultat incertain et l’accès propriétaire. Aucun SMS réel envoyé et aucune migration distante appliquée pendant ces tests.

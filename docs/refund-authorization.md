# Autorisation de remboursement

Nouveau circuit : le personnel demande un montant lié à un paiement encaissé, avec motif et preuve. Aucun mode d’exécution ou virement fictif n’est déclaré à ce stade. Le propriétaire autorise ou refuse après vérification. Une autorisation réserve le montant ; elle ne diminue pas le payé et ne crée pas de paiement négatif.

Une alerte automatique signale les remboursements autorisés au personnel. Après restitution réelle, le personnel confirme le montant autorisé, le mode, la référence (obligatoire hors espèces) et la preuve d’exécution. Cette confirmation crée une unique écriture négative distincte, avec auteur/heure d’exécution séparés de la décision du propriétaire. Le site ne réalise aucun virement. Une nouvelle tentative identique ne double pas le mouvement ; une tentative modifiée est rejetée.

Le propriétaire peut annuler une autorisation seulement après confirmation avec le personnel qu’aucune restitution n’a été effectuée ou lancée. L’agence doit coordonner cette annulation avec les paiements manuels externes ; le logiciel ne peut pas arrêter un virement déjà envoyé.

Les corrections comptables restent approuvées par le propriétaire et sont libellées « Correction comptable — sans sortie d’argent », pas « Remboursé ». Les historiques et paiements existants ne sont pas réécrits. Les anciennes demandes de remboursement conservent explicitement leur circuit de rapprochement a posteriori ; elles ne deviennent pas artificiellement de nouvelles autorisations.

Migration requise : 20261014210000_pre_authorize_rental_refunds.sql. Nouveaux statuts/colonnes uniquement dans payment_adjustments ; aucune mise à jour des paiements existants. Le nouveau code appelle une RPC v2 et refuse l’écriture si cette migration est absente. Activation sur la base partagée après sauvegarde récente et contrôles de compatibilité ; aucun merge ni déploiement production automatique.

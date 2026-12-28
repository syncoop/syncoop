# Synchroniser les locations saisonnières

Dans **Locations saisonnières → Connexions aux plateformes → Connecter un calendrier ou importer des revenus**, choisissez le logement. Sélectionnez une plateforme ou saisissez son nom. Les indications sous le champ du lien changent selon la plateforme. Réutilisez le même nom pour mettre à jour le lien ou le relevé. Pour deux annonces du même logement sur une plateforme, utilisez deux noms distincts.

## Agenda

Copiez le lien privé HTTPS d’export iCal de l’annonce. Syncoop l’enregistre chiffré et lit immédiatement le calendrier, puis le relit chaque heure si le planificateur du serveur fonctionne. Le bouton d’actualisation permet de relancer la lecture. Le dernier calendrier valide reste visible en cas d’erreur.

Chaque import réussi remplace les dates du flux. Les événements doivent avoir un UID et des dates de journées entières avec une fin exclusive. Les séries récurrentes et les événements horaires ne sont pas pris en charge. Les libellés inconnus sont classés comme indisponibilités. Les noms et les coordonnées des voyageurs ne sont pas conservés.

Le calendrier partagé et CalDAV affichent ces dates. Syncoop ne ferme pas les disponibilités sur les plateformes. Deux séjours qui se chevauchent sur un même bien demandent une vérification, notamment si les plateformes se transmettent déjà des blocages.

## Relevé au format commun

Chargez un fichier UTF-8 ou collez son contenu, avec une ligne par séjour. Adaptez les colonnes de l’export de la plateforme à cet en-tête exact.

```csv
id;arrivee;depart;brut;menage;commission;taxe
resa-123;2026-07-12;2026-07-15;360,00;40;12;0
```

Utilisez une référence stable et unique. Les montants sont en euros, positifs ou nuls. Le brut correspond aux nuitées seules. Indiquez uniquement la taxe de séjour effectivement reçue par le loueur. Cet exemple représente trois nuits, du 12 au 14 inclus, avec départ le 15.

Le relevé remplace le précédent pour ce couple logement et plateforme. Incluez tous les séjours encore à traiter. Les lignes sont rapprochées du calendrier si les dates correspondent sans ambiguïté. Une ligne de relevé peut exister indépendamment du calendrier. En cas d’annulation, corrigez aussi le relevé si nécessaire.

## Validation

Les montants importés sans conflit alimentent le prévisionnel de l’exercice en cours. Après le départ, vérifiez les données via **Ajouter un revenu**, notamment les commissions et leur traitement fiscal. Le versement suit ensuite le circuit habituel des opérations et du rapprochement bancaire.

Supprimer la connexion retire les dates et les lignes en attente associées. Les revenus déjà enregistrés restent dans les comptes.

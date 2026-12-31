# Agences immobilières

## Contrat de syndic

Dans **Mandats**, enregistrer les conditions, rouvrir le mandat et choisir **Contrat de syndic**. Le modèle vise les sociétés exerçant comme syndics professionnels en France. Il adapte les données publiques DILA, base LEGI, [annexe 1 du décret du 17 mars 1967](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000053191406), version du 25 décembre 2025, licence ouverte 2.0. Les champs adaptés concernent la personne morale, les choix du forfait et la présentation des tarifs. Contrôler les mentions et l’actualité du modèle avant utilisation.

Vérifier l’aperçu puis archiver le projet. Le PDF reste réservé aux gestionnaires et auditeurs dans la GED. La version archivée conserve les clauses et les prix. Ajouter la proposition à l’AG puis, lors de la génération des convocations, choisir explicitement le projet à joindre. Préparer séparément la [fiche d’information sur les prix et les prestations](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000044030465).

Dans **Versions archivées et dépôt signé**, déposer le PDF signé en regard de la bonne version. Ce dépôt déclaratif ne vérifie pas les signatures et ne vaut pas décision d’AG. La génération n’écrit aucune opération comptable.

## Démarrer

Créer une organisation de type **Agence immobilière ou syndic professionnel**, saisir son SIREN, puis sélectionner les activités. Une organisation professionnelle existante conserve le syndic par défaut. Son propriétaire peut ouvrir **Espace agence → Configurer l’agence** dans le menu de gauche pour ajouter la gestion locative ou la mise en location, personnaliser le nom du portail, sa couleur et son adresse de contact.

Le tableau de bord présente les structures et les biens. Dans le menu de gauche, **Suivi du cabinet** regroupe les indicateurs du syndic. Les accès aux mandats, prestations, visites, contentieux, honoraires et portefeuilles dépendent des activités et des droits de chacun.

L’agence conserve ses portefeuilles et remplacements. Créer les dossiers locatifs habituels, en nom propre ou en SCI selon le bailleur, et y enregistrer les biens. Un mandant particulier n’a pas besoin de créer une société. Dans l’espace agence, le filtre vide affiche les dossiers autorisés. Sélectionner un dossier pour créer des fiches. Le bouton **Baux et loyers** ouvre le parcours locatif existant.

| Rôle | Actions |
|---|---|
| Propriétaire de l’organisation | Configure les activités, accorde les accès au portail, valide les mandats et saisit les mouvements |
| Gestionnaire standard | Suit les contacts, messages, tâches, annonces et candidats de son portefeuille, consulte les comptes rendus |
| Comptable | Consulte son portefeuille et exporte les données |
| Technique, assistance et contentieux | Conservent leurs écrans spécialisés du cabinet |
| Client invité | Consulte les éléments associés à sa fiche et échange avec l’agence |

L’agenda affiche les tâches par jour et par heure. Les alertes filtrent les tâches échues, les candidatures reçues et les mandats arrivant à échéance sous 90 jours. Les annonces restent internes. Passer une candidature à **Acceptée** puis choisir **Préparer le bail**. Le formulaire de bail existant reprend le bien, le loyer et les coordonnées. Vérifier la répartition du nom et du prénom et compléter les conditions avant enregistrement.

## Importer

Dans **Contacts** ou **Mandats locatifs**, sélectionner un dossier puis **Importer**. Utiliser un CSV ou la première feuille d’un XLSX de 2 Mo et 500 lignes de données au maximum. L’ordre des colonnes est libre. Les en-têtes sont en français.

```csv
Nom;Email;Téléphone
Camille Martin;camille@example.org;0600000000
```

Le téléphone est facultatif. Le contrôle repère les adresses déjà présentes dans le dossier et celles répétées dans le fichier. Seules les lignes valides sont proposées à l’import.

```csv
Mandat;Date;Référence;Montant;Charges
G-104;2026-06-05;JUIN-104;950,00;100,00
```

Pour les encaissements, créer les mandats au préalable. Saisir le montant total encaissé et les charges incluses, en euros, avec deux décimales au maximum. Utiliser des références bancaires uniques dans l’organisation. Classer les opérations dans l’ordre chronologique pour chaque mandat. Une erreur de validation à la confirmation annule tout le lot.

## Tenir le journal des mandants

Le journal est auxiliaire et indépendant des livres des copropriétés et des bailleurs. Il ne génère ni ordre bancaire ni saisie dans la comptabilité d’une SCI. Le compte locataire et les quittances reposent toujours sur les opérations du bail, à rapprocher séparément. Éviter de saisir un second encaissement du même loyer dans les livres du bailleur.

1. Associer le mandat au contact et au bien. Le numéro est unique dans l’agence et les périodes d’un même bien ne se chevauchent pas. Le taux TTC s’applique au montant encaissé hors charges, avec arrondi au centime par encaissement.
2. Si nécessaire, reprendre le solde disponible positif comme première écriture. La reprise ne calcule aucun honoraire.
3. Enregistrer les encaissements et dépenses justifiés. Le coût interne ne réduit que la marge indicative, calculée comme les honoraires TTC moins les coûts renseignés.
4. Filtrer les mandats, contrôler les montants et préparer les reversements. L’action groupée porte sur les soldes disponibles positifs de la sélection. Une préparation réserve les fonds sans modifier la banque.
5. Effectuer les virements hors de Syncoop. Après vérification du relevé bancaire, confirmer chaque paiement avec sa référence et sa date ou annuler la réservation. Enregistrer séparément les honoraires effectivement prélevés.
6. Utiliser une extourne motivée pour corriger une écriture. Un reversement retourné rétablit le disponible sans rouvrir l’ancienne réservation. Chaque correction garde le lien vers l’écriture initiale.
7. Comparer le journal exporté au relevé. La banque doit correspondre au disponible, augmenté du montant réservé et des honoraires restant à prélever. Les coûts internes et leur contrepartie sont analytiques. Les colonnes débit et crédit de l’export sont en centimes.

Dans la démonstration, 950 € dont 100 € de charges donnent 59,50 € d’honoraires à 7 %. Après 120 € de plomberie, le disponible atteint 770,50 €. La préparation place cette somme en attente. Après confirmation bancaire il reste 59,50 € en banque jusqu’au prélèvement des honoraires.

Le PDF individuel couvre l’historique ou le mois choisi. Le PDF groupé, limité à 100 mandats, est réservé à l’usage interne. Le filtre de période porte sur les PDF. Les indicateurs et l’export CSV couvrent tout le journal des mandats affichés.

## Portail

Dans **Contacts**, choisir le dossier, vérifier la fiche puis inviter le client. Transmettre personnellement le code confidentiel par un canal sécurisé. Il est valable 24 heures et utilisable une fois. Le destinataire se connecte à Syncoop et choisit **Rejoindre le portail de mon agence** dans son tableau de bord. Une nouvelle invitation remplace l’accès précédent. **Révoquer** coupe l’accès de cette fiche.

Les messages sont visibles sur le portail, y compris les échanges antérieurs associés à cette fiche. Ne pas utiliser une fiche pour deux destinataires différents. Le bailleur peut télécharger son compte rendu cumulé. Pour un locataire, le propriétaire de l’organisation doit aussi partager explicitement le bail depuis le contact ayant la même adresse électronique. Le portail présente le reste dû, le dépôt versé et les quittances PDF déjà générées pour les loyers entièrement réglés.

## Données et intégrations

- `agencysettings` conserve une configuration par organisation et la version utilisée pour sérialiser les modifications concurrentes.
- `agencyrecords` regroupe des fiches validées par type dans `agencyRules.js`. Les clés de périmètre `hoa` et `condo` sont des ObjectId. Les liens métier utilisent des identifiants textuels validés. Les contacts sont uniques par dossier et adresse électronique. Les biens et les baux sont les enregistrements locatifs existants.
- `agencyjournal` conserve les mouvements horodatés, leur auteur, la séquence par mandat et les lignes équilibrées en centimes signés. Les soldes sont recalculés. La suppression d’un dossier avec journal entraîne son archivage. Les accès au portail ne sont pas rétablis par une récupération sélective.
- L’outil MCP `agency_summary` lit les volumes et soldes du portefeuille autorisé en centimes. Il ne transmet ni messages, ni coordonnées, ni références bancaires. Il ne permet aucun paiement.
- Le scénario public `/demo/agence` est accessible depuis `/fr/` lorsque les [démonstrations sont activées](pages-publiques.md). Les données sont fictives.

## Limites avant exploitation réelle

Ce premier périmètre ne fournit pas de rapprochement bancaire automatisé des fonds détenus, de génération de virements, de ventilation automatique de TVA sur honoraires ou de comptabilité générale de l’agence. Faire contrôler le journal, les reprises et les procédures par le professionnel comptable de l’agence avant d’y suivre des fonds réels.

L’import agence couvre les contacts et les encaissements. Les dossiers, biens, baux et mandats se créent depuis leurs formulaires. Les échanges utilisent le portail, sans synchronisation de boîte mail. La publication d’annonces, le dépôt externe de justificatifs, la réservation publique de visites et l’envoi périodique automatique des comptes rendus restent à développer.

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

Les alertes filtrent les tâches échues, les candidatures reçues et les mandats arrivant à échéance sous 90 jours. Les compteurs par collaborateur indiquent les dossiers en cours et en retard dans chaque onglet concerné. La date d’un prospect ou d’une vente est celle de la prochaine échéance.

- **Gestion locative** donne accès aux prospects et aux interventions par bien. Sélectionner un contact, un responsable et une date. L’étape « Mandat gagné » ne crée pas de contrat.
- **Mise en location** permet de planifier les visites d’une annonce ouverte. Deux visites actives du même responsable ne peuvent pas débuter à la même heure. Passer une candidature à **Acceptée** puis choisir **Préparer le bail**. Vérifier le nom, le prénom et les conditions du bail avant enregistrement.
- **Transaction immobilière** ajoute le suivi des ventes de l’estimation à l’acte signé. Il est désactivé par défaut. Le montant reste commercial et ne génère aucune écriture. Désactiver cette activité masque les dossiers et conserve leur historique.

### Traitements mensuels et gestion du mandat

Lors de la création du mandat, le propriétaire peut saisir ses clauses. **Projet de mandat PDF** reprend les données actuelles de l’agence, du mandant, du bien et les conditions du mandat. Il s’agit d’un document de travail. La génération n’archive aucune version signée et ne lance aucune signature électronique.

Sélectionner un dossier locatif dans **Mandats locatifs**, puis **Traitements mensuels**. Le contrôle utilise les appels de loyer dont la date d’échéance est couverte par un mandat affiché. Il indique le reste dû, les retards, les réglages d’envoi du bail et les quittances manquantes. La génération groupée crée les documents admissibles dans la GED. Elle ne les envoie pas. En cas d’interruption, les documents déjà créés sont conservés. Rouvrir l’écran pour actualiser les résultats avant de reprendre.

**Renouveler ou résilier** enregistre une nouvelle échéance et un motif. Le serveur vérifie les périodes clôturées, les encaissements et les autres mandats du bien. Les modifications restent visibles dans la fiche. Cette opération ne signe aucun document. Le registre CSV est un export chronologique de la sélection. Après le dernier jour du mandat, le montant proposé au reversement inclut le reliquat de réserve.

### Prestataires d’annonces

Les fournisseurs **Anthropic (Claude)**, **OpenAI** et **Mistral** sont désactivés par défaut. L’administrateur active chaque module et choisit son modèle. Avec une clé globale, les organisations sans clé locale peuvent utiliser le compte de l’exploitant. Sans clé globale, chaque organisation doit connecter son propre compte. Les appels peuvent être facturés par le fournisseur. Le module de lecture des factures conserve ses propres paramètres.

L’annonce reste interne jusqu’à une publication explicite. Sous **Annonces**, le propriétaire peut connecter un compte auprès d’un module actif. **Diffusion** affiche les prestataires disponibles et la portée du compte. Relire le texte avant toute transmission, y compris à une IA. Le brouillon proposé par l’IA reste dans la boîte de dialogue. Le retrait se fait séparément auprès de chaque passerelle, avant de clôturer l’annonce, de déconnecter le compte ou de désactiver la mise en location.

Le type `aiprovider` fournit `generate(credentials, { system, input, maxTokens })` et renvoie du texte. Chaque fonctionnalité définit ses instructions et les données à transmettre. Pour la rédaction, seuls le titre, le loyer en euros et le texte saisi accompagnent les instructions. Le brouillon est limité à 3 000 caractères.

Le type `listingfeed` fournit `publish(credentials, payload)` et `withdraw(credentials, { key })`. La passerelle doit utiliser la clé stable de l’annonce pour mettre à jour une publication existante. Les données transmises sont `key`, `title`, `rent` en centimes et `text`. Le module lève une erreur en cas d’échec.

Chaque module déclare ses champs de compte et sa fonction de vérification. Il peut aussi fournir `globalAccount(settings)` pour autoriser explicitement des identifiants globaux provenant des paramètres du serveur. Un compte connecté par l’agence est prioritaire. Une clé locale illisible désactive le prestataire pour cette agence. Aucun prestataire de diffusion ou de rédaction d’annonces n’est livré activé.

## Préparer les honoraires

Pour une prestation ponctuelle, saisir une référence unique par mandat, un intitulé, la date et le montant TTC. Le disponible du mandant diminue dès l’enregistrement. La banque ne diminue qu’au prélèvement effectif.

Dans **Mandats locatifs**, choisir le mois puis **Préparer les honoraires**. Le tableau et son export CSV en centimes détaillent les honoraires et prélèvements du mois par mandat. Le reste à prélever est cumulé à la fin du mois. Sans taux de TVA connu, la ventilation HT et TVA reste indéterminée. Cette opération ne crée aucune facture.

Avec MCP, utiliser `agency_import` avec l’action `serviceFee`, sa référence `serviceRef` et le montant TTC `amount` en centimes. Consulter le récapitulatif avec `agency_fees`.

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

Le journal auxiliaire ne génère aucun ordre bancaire. Dans **Mandats locatifs → Encaissement**, sélectionner le bail du bien pour enregistrer en une seule fois le mouvement mandant et le paiement du locataire dans les livres du bailleur. Vérifier la date de début et le locataire. Le bail reçoit le montant total, même en cas de règlement partiel. Les charges saisies servent au calcul des honoraires du mandat. Le compte locataire conserve ses règles habituelles d’affectation des paiements.

**Si le loyer existe déjà**, utiliser **Rapprocher un loyer déjà enregistré** uniquement lorsque l’agence a reçu les fonds. Les paiements confirmés du bien, sans source affectée et compris dans la période du mandat, sont proposés. La sélection reprend la date et le montant. L’extourne du rapprochement conserve le paiement initial. Les paiements en ligne, les opérations pour le compte d’un associé et les reprises sont exclus.

Les colonnes facultatives **Bail** et **Opération** acceptent les identifiants Syncoop. Sans ces colonnes, l’import alimente uniquement le journal. **Bail** seul crée un nouveau paiement. **Bail** et **Opération** ensemble rapprochent un paiement existant. Ne pas importer une seconde fois un paiement avec une nouvelle référence. Les droits, les liens et les montants sont revérifiés à la confirmation.

Les mouvements liés portent la mention **Bail** et la fin de son identifiant. Les corriger depuis le journal par une extourne, qui crée aussi un remboursement sur le bail à la date choisie. La modification et la suppression directes du paiement lié sont bloquées. Si une écriture échoue, par exemple sur un exercice clôturé, les deux livres restent inchangés.

1. Associer le mandat au contact et au bien. Le numéro est unique dans l’agence et les périodes d’un même bien ne se chevauchent pas. Le taux TTC s’applique au montant encaissé hors charges, avec arrondi au centime par encaissement.
2. Si nécessaire, reprendre le solde disponible positif comme première écriture. La reprise ne calcule aucun honoraire.
3. Enregistrer les encaissements et dépenses justifiés. Le coût interne ne réduit que la marge indicative, calculée comme les honoraires TTC moins les coûts renseignés.
4. Filtrer les mandats, contrôler les montants et préparer les reversements. Le montant proposé déduit la réserve de trésorerie facultative du mandat. Une préparation réserve les fonds sans modifier la banque. Les lots sont limités à 500 réservations.
5. Effectuer les virements hors de Syncoop. Après vérification du relevé bancaire, confirmer chaque paiement avec sa référence et sa date ou annuler la réservation. Enregistrer séparément les honoraires effectivement prélevés.
6. Utiliser une extourne motivée pour corriger une écriture. Un reversement retourné rétablit le disponible sans rouvrir l’ancienne réservation. Chaque correction garde le lien vers l’écriture initiale.
7. Comparer le journal exporté au relevé. La banque doit correspondre au disponible, augmenté du montant réservé et des honoraires restant à prélever. Les coûts internes et leur contrepartie sont analytiques. Les colonnes débit et crédit de l’export sont en centimes.

Dans la démonstration, 950 € dont 100 € de charges donnent 59,50 € d’honoraires à 7 %. Après 120 € de plomberie, le disponible atteint 770,50 €. La préparation place cette somme en attente. Après confirmation bancaire il reste 59,50 € en banque jusqu’au prélèvement des honoraires.

**Virements SEPA** produit un fichier XML de virements en euros pour les réservations ouvertes. Cette première version accepte les IBAN français. Le titulaire débiteur reprend le nom de l’organisation et les bénéficiaires reprennent le libellé de chaque contact. Vérifier ces noms et saisir les IBAN uniquement pour les lignes à inclure. Syncoop ne conserve pas ces IBAN. Le fichier contient les coordonnées bancaires et doit être protégé. Les identifiants de bout en bout sont stables, mais il reste possible d’exporter deux fois une réservation ouverte. Contrôler chaque dépôt auprès de la banque. [Format de référence EPC, pain.001.001.09](https://www.europeanpaymentscouncil.eu/sites/default/files/kb/file/2024-11/EPC132-08%20SCT%20C2PSP%20IG%202025%20V1.0.pdf).

Le mois choisi s’applique au PDF et à la balance mensuelle par mandat et par compte. Le journal CSV reste cumulatif. Le PDF groupé, limité à 100 mandats, est réservé à l’usage interne. Si le taux de TVA a été renseigné à la création du mandat, le journal et le PDF ventilent les honoraires TTC par encaissement. Un taux vide laisse cette ventilation indéterminée.

Après vérification du relevé et de la balance, le propriétaire peut clôturer un mandat jusqu’à un mois terminé inclus. Ce verrouillage est définitif dans l’application. Les corrections restent possibles par extourne à une date ouverte. La clôture du journal ne clôture pas l’exercice de la SCI.

## Portail

Dans **Contacts**, choisir le dossier, vérifier la fiche puis inviter le client. Transmettre personnellement le code confidentiel par un canal sécurisé. Il est valable 24 heures et utilisable une fois. Le destinataire se connecte à Syncoop et choisit **Rejoindre le portail de mon agence** dans son tableau de bord. Une nouvelle invitation remplace l’accès précédent. **Révoquer** coupe l’accès de cette fiche.

Les messages sont visibles sur le portail, y compris les échanges antérieurs associés à cette fiche. Ne pas utiliser une fiche pour deux destinataires différents. Le bailleur peut télécharger son compte rendu cumulé. Pour un locataire, le propriétaire de l’organisation doit aussi partager explicitement le bail depuis le contact ayant la même adresse électronique. Le portail présente le reste dû, le dépôt versé et les quittances PDF déjà générées pour les loyers entièrement réglés.

## Données et intégrations

- `agencysettings` conserve une configuration par organisation et la version utilisée pour sérialiser les modifications concurrentes.
- `agencyrecords` regroupe des fiches validées par type dans `agencyRules.js`. Les clés de périmètre `hoa` et `condo` sont des ObjectId. Les liens métier utilisent des identifiants textuels validés. Les contacts sont uniques par dossier et adresse électronique. Les biens et les baux sont les enregistrements locatifs existants.
- `agencyjournal` conserve les mouvements horodatés, leur auteur, la séquence par mandat et les lignes équilibrées en centimes signés. Les soldes sont recalculés. La suppression d’un dossier avec journal entraîne son archivage. Les accès au portail ne sont pas rétablis par une récupération sélective.
- Le bailleur peut également consulter son disponible et ses réservations et sélectionner un mois pour le PDF.
- Avec MCP, commencer par `agency_summary`, puis `agency_directory` pour identifier les dossiers et les collaborateurs. `agency_records` liste les fiches et les mouvements sans messages, coordonnées ou références bancaires. `agency_unmatched_rents` liste les paiements rapprochables.
- Avec le droit d’écriture, `create_rental_entity` crée un dossier bailleur vide et ouvre le premier exercice. Vérifier l’incidence sur l’abonnement et les doublons avant chaque création. `create_rental_record` ajoute un bien ou un bail simple en euros. `agency_import` accepte jusqu’à 500 actions dans une transaction. Utiliser les centimes et les points de base. Importer les contacts puis relire leurs identifiants avant les mandats. Les actions de journal restent réservées au propriétaire. Aucun outil ne transmet de virement ni ne publie d’annonce.
- `agency_month` liste les appels du mois et le reste dû en euros. `generate_rent_receipt` utilise l’identifiant d’appel pour produire une quittance dans la GED. Les nouveaux outils sont proposés aux comptes qui ont accès à une organisation professionnelle. Les droits du dossier sont vérifiés par les routes habituelles.
- Le scénario public `/demo/agence` est accessible depuis `/fr/` lorsque les [démonstrations sont activées](pages-publiques.md). Les données sont fictives.

## Limites avant exploitation réelle

Le rapprochement des fonds détenus reste manuel. Faire contrôler le journal et les reprises par le professionnel comptable de l’agence, et tester le fichier SEPA auprès de la banque avant tout dépôt réel. La facturation et la comptabilité générale de l’agence restent distinctes du journal auxiliaire.

Les échanges utilisent le portail. La synchronisation de boîte mail, le dépôt externe de justificatifs, la réservation publique de visites et l’envoi périodique automatique des comptes rendus restent à développer.

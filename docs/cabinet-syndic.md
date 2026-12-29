# Cabinet de syndic

## Mise en route

La page d'accueil d'une organisation au profil professionnel affiche le cabinet. Les copropriétés et leurs documents restent accessibles par les menus habituels. La recherche par Ctrl+K ou Cmd+K est aussi disponible depuis une copropriété gérée. Elle tient compte des immeubles accessibles et du partage du numéro de téléphone. Les SCI ne sont pas incluses dans les indicateurs de copropriété.

Dans les paramètres de l'organisation, le propriétaire ajoute un gestionnaire ou un comptable. Pour une nouvelle invitation professionnelle, l'option de démarrage sans immeuble est cochée par défaut. Les collaborateurs existants conservent leurs accès jusqu'à modification.

Dans **Cabinet → Portefeuilles**, sélectionner le collaborateur et ses immeubles. Une liste vide sans l'option « Tous les immeubles » ne donne accès à aucun immeuble. Un remplacement ajoute les immeubles indiqués entre deux dates incluses. Les dates sont calculées en UTC.

- L'accès habituel conserve les permissions du rôle initial sur le portefeuille. Le comptable reste en lecture seule.
- Les profils Technique et Contentieux limitent le travail aux visites ou aux dossiers de contentieux. L'assistance accède aux deux rubriques. Les autres pages métier sont fermées à ces profils.
- Les droits que possède une personne au titre de ses propres lots restent indépendants de son rôle au cabinet.

## Du mandat aux honoraires

1. Dans **Mandats**, créer la fiche, saisir les dates du contrat, le forfait annuel HT, la TVA, la périodicité et le nombre de visites comprises sur le mandat. Associer les pièces du dossier. Enregistrer.
2. Rouvrir la fiche. Pour une AG en préparation, sélectionner son brouillon et proposer le mandat. Le nouveau point contient les dates et les montants HT et TTC. Vérifier qu'un point équivalent n'existe pas déjà, relire la résolution et joindre le contrat à la convocation. Les pièces liées au mandat ne sont pas jointes automatiquement.
3. Après clôture, le cabinet rapproche le vote favorable et les conditions proposées. Pour un point remanié ou un second vote, contrôler le résultat et sélectionner la résolution effectivement adoptée. Pour une reprise de gestion, renseigner la date et la référence de la décision externe et lier le PV. Le gestionnaire vérifie le contenu et le montant de toute décision liée manuellement.
4. Dans **Prestations**, enregistrer les suppléments autorisés. Pour les honoraires sur travaux, cocher la case correspondante et rattacher la décision spécifique. Le montant HT de la prestation est saisi par le gestionnaire.
5. Dans **Honoraires**, vérifier les périodes, la TVA, le destinataire et la numérotation. Les lignes sans justification restent visibles mais ne peuvent pas être transmises. Le propriétaire du cabinet sélectionne les échéances et confirme la transmission sur la plateforme de facturation électronique configurée. L'export CSV reprend les périodes filtrées. Le module de facturation ponctuelle déjà présent reste indépendant.

Le calcul proposé facture d'avance un douzième du montant annuel par mois. Un trimestre regroupe trois mois à partir du mois de début. Les mois incomplets sont calculés au prorata des jours calendaires. La révision remplace le montant annuel à la date saisie. Les centimes sont arrondis en cumul. Contrôler que ces conventions correspondent au contrat avant de transmettre.

La transmission utilise le SIREN de la copropriété et la première adresse d'immeuble disponible par identifiant. En cas d'adresse incorrecte, interrompre la préparation. Une échéance réservée pour un envoi réel est exclue des nouveaux lots, y compris si le prestataire ne répond pas. Contrôler les statuts dans les paramètres de facturation avant de poursuivre. Un envoi en environnement de test ne consomme pas la période réelle.

## Visites et contentieux

Dans chaque copropriété, ouvrir **Quotidien → Visites** pour consulter les visites de cet immeuble. Les gestionnaires peuvent en ajouter ou les modifier, les comptables peuvent les consulter. Cette page est accessible quel que soit le profil de l’organisation, y compris pour les syndics bénévoles et coopératifs. Pour les syndics professionnels, **Cabinet → Visites** regroupe les mêmes fiches pour les immeubles accessibles.

Une visite peut être programmée, attribuée, enrichie de points de contrôle, puis marquée comme effectuée. Le compteur du mandat inclut les visites effectuées dans sa période. Rouvrir la fiche sauvegardée pour ajouter les photos ou créer un incident à partir des réserves. Télécharger et contrôler le rapport à diffuser, puis sélectionner les membres du conseil syndical et confirmer le partage. Les destinataires reçoivent un document dans leur espace. Les points de contrôle et leurs commentaires y figurent. Les notes, photos et PDF internes restent privés.

Un dossier de contentieux regroupe le lot, les intervenants, le principal, les frais, les échéances et la prochaine action. Cocher une échéance réglée diminue le solde de suivi. Cette action ne produit aucune écriture comptable. Les actions et échéances passées non réglées remontent au tableau de bord. Pour enrichir l'impression avec la chronologie, charger l'historique avant de lancer l'impression. Le bouton Dossier confidentiel exporte les versions du dossier et incorpore les fichiers internes au PDF dans la limite de 50 Mo. Les pièces liées de la GED restent à télécharger séparément.

## Notifications des proches

Le copropriétaire ouvre **Proches en copie** depuis le tableau de bord de l'immeuble. Il peut inviter jusqu'à cinq adresses, y compris les invitations en attente. L'invitation reste valable 48 heures. La confirmation et la désinscription demandent une action explicite du destinataire.

Les copies suivent les préférences e-mail du copropriétaire. Elles concernent les nouveaux documents, les notifications d'AG, les messages, les événements, les sondages et les interventions partagées. Elles incluent les intitulés, sauf celui des messages privés. Chaque proche reçoit un envoi individuel. Il ne reçoit aucun accès ni pièce jointe, aucun lien de vote, de signature ou de paiement. Les envois officiels suivent leurs circuits habituels. Le contrôle de propriété est refait à chaque notification éligible.

## Conseil syndical

Dans **Détails Copropriété → Gouvernance → Conseil syndical**, cliquer sur **Ajouter un membre**. Choisir le copropriétaire ou saisir le nom de la personne élue, préciser sa fonction et les dates du mandat. La gestion du conseil est disponible même quand la validation des factures est désactivée. Les copropriétaires sans compte peuvent figurer dans le conseil. Seuls les comptes liés peuvent recevoir une demande de validation.

Pour une élection adoptée en AG clôturée, choisir la résolution dans ce formulaire ou appliquer la décision depuis l’AG. Les deux chemins enregistrent le même mandat. Lorsqu’une élection est reconnue, le nom renseigné dans la résolution et les dates sont repris du vote. Pour une résolution libre, vérifier le texte et saisir les informations du mandat.

Une résolution déjà appliquée est retirée des choix. Une fiche manuelle de même fonction, mêmes dates et même personne est complétée avec la référence de l’AG. Vérifier les homonymes lorsque le rapprochement repose sur le nom. Le lien vers le compte peut être modifié dans la liste des mandats en cours.

## Validation des factures

Dans **Détails Copropriété → Propriétés**, activer la validation des factures et enregistrer. L’option est désactivée par défaut. Pour solliciter le conseil syndical, ouvrir **Gouvernance** et associer les mandats en cours aux comptes des copropriétaires concernés. Vérifier l’identité de chaque conseiller avant de lui donner accès aux justificatifs.

Dans **Budgets et Dépenses**, ouvrir une nouvelle dépense ponctuelle. Laisser le valideur vide pour créer directement la dépense. Sélectionner un autre gestionnaire ou le conseil syndical puis **Soumettre pour validation** pour demander une décision avant comptabilisation. Les destinataires sont avertis selon leurs préférences de notification.

- Le gestionnaire désigné peut valider et comptabiliser ou refuser avec un motif.
- Les conseillers liés au moment de l’envoi peuvent consulter la facture et son justificatif tant que la demande est en attente et leur mandat actif. La première réponse clôt la consultation. Un avis favorable permet ensuite à un gestionnaire de comptabiliser. Un refus doit être motivé.
- Dans **Validation des factures**, le gestionnaire peut retirer une demande en attente si le destinataire est indisponible. Pour changer de destinataire, soumettre une nouvelle demande. La désactivation masque les demandes et suspend leur traitement jusqu’à réactivation.

Vérifier la pièce et les alertes de doublon. L’avertissement de budget compare la facture seule au montant du budget sélectionné. La comptabilisation ne déclenche aucun virement.

## Reprise d’une copropriété

Dans les détails d’une copropriété sans écritures, choisir **Importer depuis un tableur**. Préparer un CSV ou la première feuille d’un XLSX avec une ligne par lot. Garder les en-têtes sur la première ligne pour un export personnalisé. Utiliser **Associer les colonnes** pour corriger les champs et **Vérifier l’aperçu** pour recalculer les résultats. Le numéro de lot et les tantièmes sont obligatoires. Les colonnes de répartition supplémentaires commencent par « Clé » suivi du nom de la clé.

Vérifier les premiers lots, les totaux et les soldes individuels (positifs pour les sommes dues). Saisir les soldes collectifs dont la banque et le fonds de travaux (105). Une différence non nulle bloque l’import. Les contrats et les fiches fournisseurs restent à reprendre séparément.

## Indicateurs

Sur le tableau de bord de la copropriété, les indicateurs apparaissent dans **Vue d’ensemble** à côté du solde. Dans le cabinet, ouvrir **Indicateurs** pour comparer les immeubles. Les gestionnaires et comptables voient les immeubles auxquels ils ont accès. Dans le cabinet, la sélection de copropriété et de responsable détermine les immeubles inclus. Les totaux sont séparés par devise. **Exporter en CSV** reprend le périmètre affiché.

- Les impayés correspondent au solde des sommes dont la date d’échéance est passée, sur les exercices ouverts. Le taux divise ce solde par le montant initial de ces échéances. Le nombre de lots en retard est indiqué à côté.
- Le solde reprend le compte bancaire principal, sans déduction des sommes affectées. La consommation du budget compare les charges courantes confirmées au budget voté de l’exercice ouvert, hors travaux. Un tiret indique une valeur indisponible. Le total bancaire ou budgétaire reste vide si un immeuble du groupe n’a pas les données correspondantes.
- Les factures à traiter comprennent les demandes en attente et les avis favorables restant à comptabiliser. Les AG comptées sont les brouillons. Le délai moyen porte sur les incidents résolus ces 365 derniers jours.
- Les échéances à 90 jours retiennent le préavis des contrats renouvelables ou la fin de contrat et la fin du mandat du syndic.

## Appels de fonds côté bailleur

Dans **Opérations** de la location ou de la SCI liée, utiliser **Appels de fonds à confirmer**. Le filtre apparaît lorsque des brouillons issus des appels sont présents pour la période et le statut choisis. Le total porte sur ces brouillons avant recherche supplémentaire. Vérifier le règlement et renseigner la part récupérable avant de confirmer. Une nouvelle transmission du même appel pour le même bien ne crée pas de deuxième opération.

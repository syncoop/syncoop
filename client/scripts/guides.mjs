// Figures are drawn from the synthetic examples in server/scripts/dev-demo.js.
export const guides = {
  'syndic-benevole': {
    title: 'Les premiers contrôles à la résidence des Lilas',
    intro: 'Vous venez de récupérer le tableur des lots et le dernier relevé de banque. Avant de préparer un appel de fonds, vérifiez que le dossier décrit bien le même immeuble que les documents transmis.',
    steps: [
      ['Vérifier les lots', 'Dans les détails de la copropriété, les trois lots de l’exemple représentent 450, 350 et 200 tantièmes. Retrouvez les 1 000 tantièmes et vérifiez le propriétaire rattaché à chaque lot.'],
      ['Retrouver les soldes', 'Comparez le solde de banque du tableau de bord au dernier relevé. Contrôlez séparément les sommes dues par les copropriétaires et le fonds de travaux.'],
      ['Préparer la prochaine AG', 'Dans Gouvernance, relevez les dates du mandat et les seuils de consultation. Ouvrez ensuite l’ordre du jour pour vérifier les points à renouveler et les contrats à joindre.']
    ],
    screen: 'copro-meeting',
    caption: 'Dans l’assemblée des Lilas, retrouvez les trois décisions à préparer, de l’approbation des comptes à la désignation du syndic.',
    faq: ['Comment retrouver une décision de l’ancien syndic ?', 'L’historique de gouvernance conserve les décisions enregistrées et renvoie à l’assemblée lorsqu’elle est liée. Pour une décision antérieure à la reprise, vous pouvez saisir sa date d’effet et ajouter une note indiquant où retrouver le procès-verbal.']
  },
  'gestion-copropriete': {
    title: 'Organiser les documents d’une intervention',
    intro: 'Un même chantier laisse plusieurs traces dans la copropriété. Le conseil syndical a besoin du constat, les votants doivent comparer les devis et la personne chargée des comptes doit retrouver la facture.',
    steps: [
      ['Pendant la visite', 'Attribuez la visite, renseignez les points de contrôle et ouvrez un incident à partir d’une réserve. Conservez les photos avec la fiche pour documenter l’évolution du problème.'],
      ['Avant le vote', 'Dans les pièces justificatives de l’assemblée, sélectionnez les devis et associez-les aux résolutions concernées. Un devis commun à plusieurs points ne figure qu’une fois dans la liste générale.'],
      ['Après les travaux', 'Rattachez la facture à la dépense et au budget concerné. Dans les comptes, vérifiez le règlement puis conservez le justificatif pour la revue de fin d’exercice.']
    ],
    screen: 'copro-meeting',
    caption: 'L’ordre du jour et les pièces de la séance donnent deux points d’entrée pour retrouver un devis.',
    faq: ['Un proche peut-il recevoir les notifications ?', 'Un copropriétaire peut inviter un proche à recevoir certaines notifications en copie. Après confirmation, le proche reçoit les messages concernés sans obtenir d’accès au dossier, de pièce jointe ni de lien de vote, de signature ou de paiement.']
  },
  'comptabilite-copropriete': {
    title: 'Comment se répartit un appel de 2 000 € ?',
    intro: 'À la résidence des Lilas, le budget courant utilise les tantièmes généraux. L’appel est émis en une échéance. Chaque lot reçoit sa quote-part du budget selon son nombre de tantièmes sur 1 000.',
    table: [['Lot', 'Calcul de la provision', 'Montant appelé'], ['Lot 1', '2 000 € × 450 / 1 000', '900 €'], ['Lot 2', '2 000 € × 350 / 1 000', '700 €'], ['Lot 3', '2 000 € × 200 / 1 000', '400 €']],
    steps: [
      ['Comparer les appels aux règlements', 'Dans l’exemple, les deux premiers versements de 900 € et 700 € couvrent 1 600 €. Il reste 400 € à encaisser sur cet appel. Vérifiez la date d’exigibilité avant de préparer une relance.'],
      ['Distinguer les dépenses', 'La facture d’eau de 180 € est rattachée au budget courant. La cotisation de 500 € au fonds de travaux a son propre budget. Ces montants répondent à deux questions différentes lors de la revue des comptes.']
    ],
    screen: 'copro-dashboard',
    caption: 'Le tableau de bord affiche le solde bancaire de la résidence. Pour comprendre ce montant, consultez le détail des mouvements du compte.',
    faq: ['Comment préparer les comptes pour l’AG ?', 'Sélectionnez l’exercice clôturé pour préparer les comptes à joindre à la convocation. Vérifiez les annexes, puis associez les factures à partager. Après le vote, l’approbation peut être enregistrée depuis les décisions adoptées.']
  },
  'assemblee-generale': {
    title: 'Préparer trois votes à partir du même dossier',
    intro: 'L’assemblée de la résidence des Lilas comporte trois points. Chacun s’appuie sur des informations différentes. Ouvrez l’ordre du jour et les pièces justificatives pour les examiner avant la séance.',
    steps: [
      ['Approbation des comptes', 'Choisissez l’exercice clôturé et contrôlez la date de fin et les montants proposés. Vérifiez les factures accessibles aux participants dans les pièces de l’AG.'],
      ['Budget prévisionnel', 'Vérifiez les dates de l’exercice proposé et le total du budget. Si la ventilation comptable manque après le vote, répartissez le montant par compte et par clé avant de l’enregistrer.'],
      ['Désignation du syndic', 'Relisez le nom du candidat, les dates du mandat et les honoraires. Le montant TTC est calculé à partir du forfait HT et du taux de TVA. Pensez à joindre le contrat au point concerné.']
    ],
    screen: 'copro-accounting',
    caption: 'L’exercice dont les comptes sont soumis au vote peut différer de celui du budget à venir. Vérifiez les deux périodes dans la comptabilité.',
    faq: ['Quelles décisions peut-on appliquer après la séance ?', 'Après clôture, le gestionnaire sélectionne les décisions reconnues parmi celles qui ont été adoptées. Les mandats, seuils et budgets peuvent ainsi être repris. Une résolution amendée demande une vérification manuelle et les appels de fonds restent en brouillon.']
  },
  'gestion-sci': {
    title: 'Faire le point sur les deux biens de la SCI du Rhin',
    intro: 'Alice et Bruno détiennent respectivement 60 et 40 parts de la SCI. La société loue une boutique et un appartement. Le tableau de bord réunit les associés, le solde bancaire, les loyers en retard et les opérations à confirmer.',
    steps: [
      ['Retrouver les deux baux', 'Ouvrez les baux en cours depuis le tableau de bord. Pour l’appartement, le bail prévoit 600 € de loyer et 60 € de charges. La boutique a ses propres conditions, avec une TVA renseignée dans le bail.'],
      ['Identifier le loyer manquant', 'Repartez des échéances du bail concerné et comparez-les aux règlements. Un solde bancaire positif peut coexister avec un impayé sur un logement.'],
      ['Présenter les dépenses par bien', 'Dans les justificatifs de la société, retrouvez la facture de plomberie de la boutique. L’assurance concerne l’appartement. Cette distinction permet d’expliquer aux associés les coûts de chaque bien.']
    ],
    screen: 'sci-rentals',
    caption: 'Les deux baux dépendent de la même SCI. Ouvrez une fiche pour consulter ses conditions et ses échéances.',
    faq: ['Comment suivre les changements entre associés ?', 'Les détails de la SCI regroupent les associés et les mouvements de parts. Pour examiner les sommes avancées à la société ou remboursées, consultez également les comptes courants.']
  },
  'comptabilite-sci': {
    title: 'Lire les comptes de la SCI du Rhin',
    intro: 'La SCI de démonstration tient les comptes d’une boutique et d’un appartement. Pour préparer la clôture, choisissez un exercice et rapprochez les écritures de leurs justificatifs.',
    steps: [
      ['Vérifier les recettes', 'Sur le bail de l’appartement, retrouvez l’échéance de 660 € charges comprises. Comparez les versements aux périodes appelées pour identifier le mois qui manque.'],
      ['Contrôler une réparation', 'La facture de plomberie de 240 € concerne la boutique. L’exemple enregistre 40 € de TVA. Vérifiez le montant total, la ventilation et le rattachement au bien à partir de la pièce.'],
      ['Passer des opérations au résultat', 'Consultez les états de l’exercice puis les formulaires disponibles pour la société. Avant de reprendre un montant, vérifiez l’exercice sélectionné et les opérations restant à confirmer.']
    ],
    screen: 'sci-dashboard',
    caption: 'Les indicateurs de trésorerie et de loyers en retard orientent les vérifications à faire avant la clôture.',
    faq: ['Où retrouver les investissements de la SCI ?', 'L’onglet des immobilisations regroupe les éléments enregistrés pour les biens de la société. Vous pouvez y contrôler leur valeur et leur durée avant d’examiner les amortissements de l’exercice.']
  },
  'gestion-locative': {
    title: 'Deux baux, deux façons de suivre les charges',
    intro: 'Dans « Locations de Chloé », le deux-pièces meublé et la maison de ville ont chacun leur bail. Comparez les conditions avant de rapprocher les règlements du mois.',
    table: [['Logement', 'Loyer et charges', 'Échéance mensuelle'], ['Deux-pièces meublé', '750 € + 50 € de forfait', '800 €'], ['Maison de ville', '900 € + 60 € de provisions', '960 €']],
    steps: [
      ['Contrôler le bail', 'Retrouvez les locataires, la date de prise d’effet, le loyer et les charges. Le dépôt de garantie de 1 500 € du meublé est enregistré séparément de l’échéance mensuelle.'],
      ['Suivre le paiement', 'Comparez les échéances et les règlements du locataire. Si une somme manque, ouvrez le détail du bail pour retrouver la période concernée avant de préparer une relance.'],
      ['Préparer la régularisation', 'Pour la maison, consultez les provisions versées sur la période et les charges à répartir. Vérifiez le détail du calcul avant de communiquer le solde au locataire.']
    ],
    screen: 'location-dashboard',
    caption: 'Depuis le tableau de bord du bailleur, passez des loyers en retard aux baux concernés.',
    faq: ['Où retrouver les documents d’une location ?', 'La fiche du bail permet de consulter les échéances et de retrouver les documents liés à la location, notamment les courriers et les états des lieux. Les documents du propriétaire restent accessibles dans son dossier.']
  },
  lmnp: {
    title: 'Comprendre les recettes du meublé et du studio',
    intro: 'Le dossier de Chloé associe un deux-pièces meublé loué à l’année, un studio de vacances et une maison louée nue. Dans le résultat de la location meublée, les recettes du deux-pièces et du studio apparaissent séparément.',
    table: [['Recettes de l’exemple', 'Origine', 'Montant annuel'], ['Location meublée à l’année', '12 échéances de 800 €', '9 600 €'], ['Studio de vacances', 'Séjours et ménage', '5 895 €'], ['Total des meublés', 'Deux logements', '15 495 €']],
    steps: [
      ['Retrouver les immobilisations', 'Pour le deux-pièces acheté 140 000 €, le dossier distingue 20 000 € de terrain et 120 000 € de construction. Le mobilier de 7 000 € est enregistré sur une ligne distincte. Ces valeurs sont propres à l’exemple.'],
      ['Lire la comparaison', 'Dans le résultat, repérez le régime utilisé, les recettes retenues et les amortissements pris en compte. Vérifiez aussi l’indication d’exercice estimé ou clôturé avant de comparer les montants.']
    ],
    screen: 'location-seasonal',
    caption: 'Les séjours du studio expliquent la part des recettes issue de la location de courte durée.',
    faq: ['Pourquoi les loyers de la maison ne figurent-ils pas dans ce total ?', 'Le bail de la maison est enregistré en location nue. Ses recettes se consultent dans le volet des revenus fonciers du même dossier.']
  },
  'location-saisonniere': {
    title: 'Retrouver le virement de 953 € du mois de juin',
    intro: 'Le studio de vacances de Chloé totalise 14 nuitées en juin. Le relevé de plateforme distingue le prix des nuitées, les frais de ménage facturés au voyageur et la commission retenue.',
    table: [['Ligne du relevé', 'Effet sur le versement', 'Cumul'], ['Nuitées', '+ 980 €', '980 €'], ['Ménage', '+ 120 €', '1 100 €'], ['Commission', '− 147 €', '953 €']],
    steps: [
      ['Identifier le versement', 'Sélectionnez le studio et retrouvez la ligne de juin. La taxe de séjour renseignée est nulle dans cet exemple. La date de versement permet de retrouver les 953 € sur le relevé bancaire.'],
      ['Comparer les plateformes', 'Le dossier comporte aussi des séjours en juillet et en août. Comparez les nuitées, le montant brut, les frais et le net par plateforme pour expliquer les écarts entre les mois.'],
      ['Retrouver le total annuel', 'Les recettes de location et de ménage du studio s’élèvent à 5 895 € sur les trois mois. Le total des virements est inférieur puisque les commissions ont été retenues.']
    ],
    screen: 'location-dashboard',
    caption: 'Le studio de vacances et les logements loués à l’année partagent le même dossier de bailleur.',
    faq: ['Que peut-on vérifier pour chaque logement ?', 'Le récapitulatif par bien indique notamment les nuitées, le prix moyen et le taux d’occupation calculés à partir des périodes saisies. Vérifiez les dates et le nombre de nuits lorsque plusieurs plateformes sont utilisées.']
  },
  'auto-hebergement': {
    title: 'Que faut-il héberger pour utiliser Syncoop ?',
    intro: 'Le dépôt fournit une configuration Docker Compose pour les trois usages. Une même installation peut accueillir une copropriété, une SCI et un dossier de bailleur, chacun avec ses membres et ses données.',
    steps: [
      ['Choisir le point d’entrée HTTPS', 'Si vous disposez déjà d’un reverse proxy, dirigez-le vers le port local du service web. Sinon, la configuration Caddy fournie peut prendre en charge le domaine et les certificats sur les ports 80 et 443.'],
      ['Préparer la configuration', 'Copiez le modèle .env.example et renseignez le domaine, les secrets et la messagerie. Le service web distribue l’interface et transmet les requêtes de l’application à l’API Node.js. MongoDB stocke les données et un volume conserve les fichiers envoyés.'],
      ['Contrôler les sauvegardes', 'Le point de contrôle /api/health permet de surveiller la base, les tâches et les sauvegardes. Copiez les archives quotidiennes hors du serveur, puis testez la restauration sur une installation vierge. Ouvrez un dossier et un justificatif pour vérifier le résultat.']
    ],
    screen: 'copro-dashboard',
    caption: 'Une seule installation permet de passer des baux d’une SCI au tableau de bord d’une copropriété, selon les droits de l’utilisateur.',
    faq: ['Faut-il charger les exemples dans ma base ?', 'Non. La démonstration facultative lit des fichiers fictifs fournis avec le serveur. Elle reste désactivée par défaut. Pour l’afficher, activez DEMO_ENABLED dans la configuration Compose et reconstruisez le client et le serveur.']
  }
}

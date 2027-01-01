/** Presentation of the application: home page, about and help. */
export const en = {
  menu: { open: 'Open the menu', logout: 'Log out' },
  game: {
    fast_forward: 'Fast forward ×2',
    saved: '{amount} saved', best: 'Record: {amount}', lives: 'Lives left',
    keys: 'Mouse or finger: aim, and press to throw bricks. Keyboard: arrows and space bar, P for a pause.',
    year: 'Year {year}', year_boss: 'Year {year}: something big is coming',
    start: { title: 'You broke the wall!', text: 'Bad timing: the taxes, the charges and the troubles saw the hole. Defend your house with the bricks which are left. Green labels help you: catch them. Blue ones with a ♥ are friends: do not shoot them, let them come home.', button: 'Defend the house' },
    paused: { title: 'Meeting adjourned', text: 'The invaders are having a coffee.', button: 'Go on' },
    over: { title: 'The wall fell', text: '{amount} saved, and {years} years closed. In real life, pay them all the same.', button: 'Rebuild and try again' },
    invaders: {
      waste: 'Waste collection tax', vacancy: 'Vacant homes tax', surcharge: '10% surcharge',
      bulbs: 'Lobby light bulbs', hedge: 'Hedge trimming', badge: '€45 key fob', meters: 'Meter readings',
      cellar: 'Flooded basement', drill: 'Sunday drilling', wasps: 'Wasp nest', outage: 'Power cut', bins: 'Runaway bins', keys: 'Keys down the shaft',
      caretaker: 'Caretaker', neighbour: 'Handy neighbour', plumber: 'Punctual plumber',
      pipes: 'NEW RISERS', asbestos: 'ASBESTOS REMOVAL', foundation: 'FOUNDATION REPAIRS',
      property_tax: 'Property tax', cfe: 'CFE', csg: 'CSG', vat: 'VAT', form: 'Form 2044, page 4', stamp: 'Registration duties',
      call: 'Call for funds', fees: 'File fees', copy: 'Photocopy at €3', postage: 'Postage', elevator: 'Lift contract', cleaning: 'Cleaning of the stairs', water: 'Water of the common parts', insurance: 'Insurance +12%',
      leak: 'Leak on the 3rd floor', boiler: 'Boiler on strike', intercom: 'Silent intercom', gate: 'Gate stuck open', item27: 'Item 27 of the agenda', pigeons: 'Pigeons', rats: 'Rats', late: 'Late payment', fire: 'Fire',
      housing_aid: 'Housing benefit (APL)', tenant: 'Tenant', bank: 'Bank',
      roof: 'ROOF TO REDO', facade: 'NEW FACADE', audit: 'TAX AUDIT', standards: 'LIFT UP TO STANDARDS'
    },
    bonuses: { subsidy: 'Subsidy', volunteer: 'Volunteer with a trowel', unanimity: 'Unanimous vote' }
  },
  home: {
    entities: 'My structures',
    cards: 'Cards', table: 'Table', occupied: 'Let', vacant: 'Vacant', occupancy: 'Occupancy', active: 'Active', status: 'Status',
    missingShares: 'Missing shares', hasDebt: 'Outstanding balance', settled: 'Zero balance', credit: 'Credit balance',
    structureType: 'Structure type',
    noMatchingStructures: 'No matching structures.',
    noMatchingAssets: 'No matching properties.',
    assets: 'My properties',
    noAssets: 'No properties in your active structures.',
    no_notification: 'No notification.',
    calm: 'All is well, breathe.',
    read_all: 'Mark all as read',
    title: 'Manage your property portfolio',
    agent: {
      title: 'For independent real estate agents',
      text: 'Follow each property from the first conversation with its owner through to signing.',
      features: ['Contacts and prospect follow-up', 'Mandates and sales milestones', 'Rental listing distribution', 'Online viewing bookings', 'Application and offer tracking']
    },
    agency: {
      title: 'For property agencies',
      text: 'Choose condominium management, rental management or letting for your team.',
      features: ['Shared portfolios, calendar and client messages', 'Contact import from Excel or CSV', 'Listings, applications and viewings', 'Management mandates and PDF statements', 'French management contract drafts for meeting notices', 'Fee tracking and manual transfer confirmation']
    },
    catchMsg: 'Accounts, assemblies, rents, letters and taxes in one place, with the French rules built in. For volunteers, families and professionals who like transparency. Freely.',
    explore: 'Discover Syncoop',
    action_button: 'Create an account',
    login_button: 'Sign in',
    dashboard_button: 'Open my dashboard',
    condo: {
      title: 'For condominiums',
      text: 'Volunteer, cooperative or professional syndic: the whole year, from the budget to the approval of the accounts.',
      features: [
        'Accounting of the condominiums and its five yearly statements, closing and approval of the accounts',
        'Budgets, calls for funds, works fund, loans and subsidies',
        'Expenses shared by shares, special keys or meters, with the fixed part of the heating',
        'Assemblies: convening letter, votes in the room, by correspondence or by a representative, majorities, minutes',
        'Works plan of the next ten years, maintenance log and national register',
        'Sale of an estate, with the accounts of the seller and the buyer'
      ]
    },
    sci: {
      title: 'For SCI',
      text: 'With income tax (IR) or corporate tax (IS): the rentals and the life of the company, without a second software.',
      features: [
        'Leases, rent calls, receipts, deposits and inspections',
        'Yearly revision of the rents and adjustment of the charges',
        'IR: property income, share of each associate and figures of the 2072',
        'IS: accounting, depreciation, balance sheet and figures of the 2065 and 2033',
        'VAT, invoices and credit notes for the rentals which have it',
        'Associates, current accounts, assemblies and calendar of the declarations',
        'Unfurnished, furnished, student, mobility and commercial leases, with the follow-up of the 10% limit of an SCI with income tax'
      ]
    },
    owner: {
      title: 'For rentals in your own name',
      text: 'Furnished (LMNP or LMP) or not, alone or in joint ownership: the leases, the accounts and the taxes, without creating a company.',
      features: [
        'Flat rate and real expenses compared every year, for the furnished and the unfurnished rentals',
        'Depreciation of the property and the furniture, limited as the law asks, with the rest kept for later',
        'Figures of the 2031, 2033 and 2044, losses of the previous years, thresholds to watch',
        'Estimate of the taxes before the sale of a property, and of the social levies',
        'Unfurnished, furnished, student and mobility leases, with the inventory of the furniture',
        'Tourist rentals: income by platform, commissions, nights, tourist tax, registration number and VAT',
        'No bookings and no messages to the guests: they stay on your platforms'
      ]
    },
    both_title: 'And for all',
    both: {
      bank: { title: 'Bank', text: 'Import the statements, match them with what is expected, prepare the SEPA direct debits.' },
      invoice: { title: 'Reading of the invoices', text: 'Give a PDF or a photo: the expense is filled in, and you check it. By default, nothing leaves the server.' },
      late: { title: 'Late payments', text: 'Reminders, formal notice, interest at the legal rate and recovery costs. Nothing leaves without your decision.' },
      letters: { title: 'Letters', text: 'Templates, digital delivery with proof, registered letters, and the follow-up of every sending.' },
      daily: { title: 'Daily life', text: 'Incidents and works, suppliers and contracts, meters, calendar, polls and messages.' },
      documents: { title: 'Documents', text: 'A shared space, where each person sees what concerns them.' },
      einvoice: { title: 'Electronic invoices', text: 'Receive and send them through a registered platform, or download the file.' },
      assistant: { title: 'AI assistants', text: 'Connect your AI assistant: it reads what you can read, and can prepare a task or an expense if you accept it. It never pays or votes.' },
      phone: { title: 'On a phone', text: 'Everything also works on a small screen, and the site can be installed like an application.' }
    },
    optional: 'The external services (bank connection, letters, card payments, electronic invoices, artificial intelligence) are optional: everything can be done without them. Some depend on the settings of this site.',
    values_title: 'Our principles',
    values: {
      freedom: { title: 'Free software', text: 'Open source, with the AGPL license. Export your data, leave when you want, or host your own instance.' },
      transparency: { title: 'Transparency', text: 'The co-owners and the associates follow the accounts and the decisions, without waiting for the yearly assembly.' },
      tools: { title: 'Less paperwork', text: 'The calculations, the documents and the dates are prepared for you. You keep the decisions.' },
      pro: { title: 'For professionals as well', text: 'An organisation can manage several condominiums, SCI and rentals, with several managers.' }
    },
    start_title: 'Ready to start?',
    start_text: 'Create your account, then your first condominium, SCI or rental. The help shows the steps.'
  },
  about: {
    text: 'Syncoop is free software for managing French condominiums, property companies (SCI) and furnished or unfurnished rentals. Agencies can combine condominium management, rental management and letting, assign portfolios and share management statements through a client portal.',
    license: 'Its source code is open, with the AGPL license: anybody can read it, improve it and host it.',
    limits: 'It prepares the accounts, the documents and the figures of the declarations, but does not replace the advice of an accountant or a lawyer.',
    name: {
      title: 'Why "Syncoop"?', word: 'syncope (noun)', faint: 'Short faint, common when opening a call for funds.',
      letters: 'Letters disappear from the French words “syn(dicat) coop(ératif)”. Think of a condominium managed by its co-owners. Or by a professional property manager who works closely with them.', saint: 'In French, sounds like "saint coop", the patron saint of the condominiums. Hence the halo above the house.',
      cure: '(own name): the cure for the first one, thanks to the second one, with the blessing of the third one.'
    }
  },
  notfound: {
    title: 'A short syncope', text: 'This page does not exist, or not anymore. Nothing is lost: your data is fine.', back: 'Come round on the home page'
  },
  help: {
    intro: 'The main steps, for a condominium, an SCI or rentals in your own name.',
    condo: 'Condominium',
    sci: 'SCI',
    owner: 'Rentals in your own name',
    owner_title: 'Create the activity',
    owner_text: 'From your dashboard, create it with the names of the owners, their parts and the tax regime: flat rate or real expenses. It can change from one year to the next.',
    furnished_title: 'Add the properties, the furniture and the leases',
    furnished_text: 'Add the properties, then their lease: unfurnished, furnished, student or mobility. The entry inspection has the inventory of the furniture.',
    seasonal_title: 'Record the tourist rentals',
    seasonal_text: 'Add the income by stay or by monthly statement, with the commission and the tourist tax. The nights of a main home are counted, and the payment is prepared in the operations.',
    taxes_title: 'Prepare the taxes',
    taxes_text: 'Add the fixed assets of the furnished rentals (land, building, furniture). The page of the result compares both regimes, and gives the figures of the 2031 and 2033, or of the 2044 for the unfurnished rentals. It also estimates the taxes on a sale. Then close the year.',
    company_title: 'Create the SCI',
    company_text: 'From your dashboard, create the SCI with its tax system (IR or IS), then add its associates, their shares and the managers.',
    properties_title: 'Add the properties and the leases',
    properties_text: 'Add the properties, then a lease for each tenant: rent, charges, deposit, and VAT if there is one.',
    rents_title: 'Follow the rents',
    rents_text: 'The rents are called each period. Record the payments or import the bank statements, then give the receipts. The late payments are listed.',
    operations_title: 'Record the operations',
    operations_text: 'Add the charges, the works, the loans and the taxes, by hand or from the invoice.',
    result_title: 'Prepare the result and the declarations',
    result_text: 'The page of the result gives the figures of the 2072 (IR) or of the 2065 and 2033 (IS), and the VAT. The deadlines are in their own page.',
    associates_title: 'Gather the associates',
    associates_text: 'Prepare the yearly assembly on the accounts, its votes and its minutes, and share the documents.'
  }
}

export const fr = {
  menu: { open: 'Ouvrir le menu', logout: 'Se déconnecter' },
  game: {
    fast_forward: 'Avance rapide ×2',
    saved: '{amount} économisés', best: 'Record : {amount}', lives: 'Vies restantes',
    keys: 'Souris ou doigt : visez, et appuyez pour lancer des briques. Clavier : flèches et barre d\'espace, P pour une pause.',
    year: 'Exercice {year}', year_boss: 'Exercice {year} : du lourd arrive',
    start: { title: 'Vous avez cassé le mur !', text: 'Mauvais moment : les taxes, les charges et les galères ont vu la brèche. Défendez votre maison avec les briques qui restent. Les étiquettes vertes vous aident : attrapez-les. Les bleues avec un ♥ sont des amis : ne tirez pas dessus, laissez-les rentrer.', button: 'Défendre la maison' },
    paused: { title: 'Séance suspendue', text: 'Les envahisseurs prennent un café.', button: 'Reprendre' },
    over: { title: 'Le mur est tombé', text: '{amount} économisés, et {years} exercices clôturés. Dans la vraie vie, payez-les quand même.', button: 'Reconstruire et recommencer' },
    invaders: {
      waste: 'Taxe ordures ménagères', vacancy: 'Taxe logements vacants', surcharge: 'Majoration de 10 %',
      bulbs: 'Ampoules du hall', hedge: 'Taille des haies', badge: 'Badge à 45 €', meters: 'Relevé des compteurs',
      cellar: 'Cave inondée', drill: 'Perceuse du dimanche', wasps: 'Nid de guêpes', outage: 'Panne de courant', bins: 'Poubelles en cavale', keys: 'Clés dans la gaine',
      caretaker: 'Gardienne', neighbour: 'Voisin bricoleur', plumber: 'Plombier à l’heure',
      pipes: 'COLONNES À REFAIRE', asbestos: 'DÉSAMIANTAGE', foundation: 'FONDATIONS À REPRENDRE',
      property_tax: 'Taxe foncière', cfe: 'CFE', csg: 'CSG', vat: 'TVA', form: 'Formulaire 2044, page 4', stamp: 'Droits d\'enregistrement',
      call: 'Appel de fonds', fees: 'Frais de dossier', copy: 'Photocopie à 3 €', postage: 'Affranchissement', elevator: 'Contrat d\'ascenseur', cleaning: 'Ménage de l\'escalier', water: 'Eau des parties communes', insurance: 'Assurance +12 %',
      leak: 'Fuite au 3e', boiler: 'Chaudière en grève', intercom: 'Interphone muet', gate: 'Portail bloqué ouvert', item27: 'Point 27 de l\'ordre du jour', pigeons: 'Pigeons', rats: 'Rats', late: 'Retard de paiement', fire: 'Incendie',
      housing_aid: 'APL', tenant: 'Locataire', bank: 'Banque',
      roof: 'TOITURE À REFAIRE', facade: 'RAVALEMENT', audit: 'CONTRÔLE FISCAL', standards: 'ASCENSEUR AUX NORMES'
    },
    bonuses: { subsidy: 'Subvention', volunteer: 'Bénévole avec une truelle', unanimity: 'Vote à l\'unanimité' }
  },
  home: {
    entities: 'Mes structures',
    cards: 'Cartes', table: 'Tableau', occupied: 'Loué', vacant: 'Vacant', occupancy: 'Occupation', active: 'En cours', status: 'Statut',
    missingShares: 'Tantièmes manquants', hasDebt: 'Solde débiteur', settled: 'Solde nul', credit: 'Solde créditeur',
    structureType: 'Type de structure',
    noMatchingStructures: 'Aucune structure ne correspond à la recherche.',
    noMatchingAssets: 'Aucun bien ne correspond à la recherche.',
    assets: 'Mes biens',
    noAssets: 'Aucun bien dans vos structures actives.',
    no_notification: 'Aucune notification.',
    calm: 'Tout va bien, respirez.',
    read_all: 'Tout marquer comme lu',
    title: 'Gérez votre portefeuille immobilier',
    agent: {
      title: 'Pour les mandataires immobiliers',
      text: 'Suivez chaque bien du premier échange avec le propriétaire jusqu’à la signature.',
      features: ['Contacts et suivi des prospects', 'Mandats et étapes de la vente', 'Diffusion des annonces de location', 'Réservation de visites en ligne', 'Suivi des candidatures et des offres']
    },
    agency: {
      title: 'Pour les agences',
      text: 'Activez les activités de votre équipe parmi le syndic, la gestion locative et la mise en location.',
      features: ['Portefeuilles, agenda partagé et messagerie client', 'Import des contacts depuis Excel ou CSV', 'Annonces, candidatures et visites', 'Mandats de gestion et comptes rendus PDF', 'Projets de contrat de syndic à joindre aux convocations d’AG', 'Suivi des honoraires et confirmation manuelle des reversements']
    },
    catchMsg: 'Comptes, assemblées, loyers, courriers et fiscalité au même endroit, avec les règles françaises intégrées. Pour les bénévoles, les familles et les professionnels qui aiment la transparence. Libre et gratuit.',
    explore: 'Découvrir Syncoop',
    action_button: 'Créer un compte',
    login_button: 'Se connecter',
    dashboard_button: 'Ouvrir mon tableau de bord',
    condo: {
      title: 'Pour les copropriétés',
      text: 'Syndic bénévole, coopératif ou professionnel : toute l\'année, du budget à l\'approbation des comptes.',
      features: [
        'Comptabilité de copropriété et ses cinq annexes, clôture et approbation des comptes',
        'Budgets, appels de fonds, fonds de travaux, emprunts et subventions',
        'Dépenses réparties par tantièmes, clés spéciales ou compteurs, avec la part fixe du chauffage',
        'Assemblées : convocation, votes en séance, par correspondance ou par un mandataire, majorités, procès-verbal',
        'Plan de travaux sur dix ans, carnet d\'entretien et registre national',
        'Vente d\'un lot, avec les comptes du vendeur et de l\'acheteur'
      ]
    },
    sci: {
      title: 'Pour les SCI',
      text: 'À l\'impôt sur le revenu (IR) ou sur les sociétés (IS) : les locations et la vie de la société, sans second logiciel.',
      features: [
        'Baux, appels de loyer, quittances, dépôts de garantie et états des lieux',
        'Révision annuelle des loyers et régularisation des charges',
        'IR : revenus fonciers, part de chaque associé et montants de la 2072',
        'IS : comptabilité, amortissements, bilan et montants des 2065 et 2033',
        'TVA, factures et avoirs pour les locations qui y sont soumises',
        'Associés, comptes courants, assemblées et calendrier des déclarations',
        'Baux vides, meublés, étudiants, mobilité et commerciaux, avec le suivi de la limite de 10 % d\'une SCI à l\'IR'
      ]
    },
    owner: {
      title: 'Pour les locations en nom propre',
      text: 'Meublées (LMNP ou LMP) ou vides, seul ou en indivision : les baux, les comptes et la fiscalité, sans créer de société.',
      features: [
        'Forfait et régime réel comparés chaque année, pour les locations meublées et vides',
        'Amortissement du bien et du mobilier, limité comme le veut la loi, avec le report du reste',
        'Montants des 2031, 2033 et 2044, déficits antérieurs, seuils à surveiller',
        'Estimation de l\'impôt avant la vente d\'un bien, et des prélèvements sociaux',
        'Baux vides, meublés, étudiants et mobilité, avec l\'inventaire du mobilier',
        'Locations saisonnières : revenus par plateforme, commissions, nuits, taxe de séjour, numéro d\'enregistrement et TVA',
        'Ni réservations, ni messages aux voyageurs : ils restent sur vos plateformes'
      ]
    },
    both_title: 'Et pour tous',
    both: {
      bank: { title: 'Banque', text: 'Importez les relevés, rapprochez-les de ce qui est attendu, préparez les prélèvements SEPA.' },
      invoice: { title: 'Lecture des factures', text: 'Donnez un PDF ou une photo : la dépense est remplie, et vous la vérifiez. Par défaut, rien ne quitte le serveur.' },
      late: { title: 'Impayés', text: 'Relances, mise en demeure, intérêts au taux légal et frais de recouvrement. Rien ne part sans votre décision.' },
      letters: { title: 'Courriers', text: 'Modèles, remise numérique avec preuve, lettres recommandées et suivi de chaque envoi.' },
      daily: { title: 'Quotidien', text: 'Incidents et travaux, fournisseurs et contrats, compteurs, calendrier, sondages et messages.' },
      documents: { title: 'Documents', text: 'Un espace partagé, où chacun voit ce qui le concerne.' },
      einvoice: { title: 'Factures électroniques', text: 'Recevez-les et envoyez-les par une plateforme agréée, ou téléchargez le fichier.' },
      assistant: { title: 'Assistants IA', text: 'Connectez votre assistant IA : il lit ce que vous pouvez lire, et peut préparer une tâche ou une dépense si vous l\'acceptez. Il ne paie et ne vote jamais.' },
      phone: { title: 'Sur téléphone', text: 'Tout fonctionne aussi sur un petit écran, et le site peut s\'installer comme une application.' }
    },
    optional: 'Les services externes (connexion bancaire, courrier, paiement par carte, factures électroniques, intelligence artificielle) sont facultatifs : tout peut se faire sans eux. Certains dépendent des réglages de ce site.',
    values_title: 'Nos principes',
    values: {
      freedom: { title: 'Logiciel libre', text: 'Open source, sous licence AGPL. Exportez vos données, partez quand vous voulez, ou hébergez votre propre instance.' },
      transparency: { title: 'Transparence', text: 'Les copropriétaires et les associés suivent les comptes et les décisions, sans attendre l\'assemblée annuelle.' },
      tools: { title: 'Moins de paperasse', text: 'Les calculs, les documents et les dates sont préparés pour vous. Les décisions restent les vôtres.' },
      pro: { title: 'Aussi pour les professionnels', text: 'Une organisation peut gérer plusieurs copropriétés, SCI et locations, avec plusieurs gestionnaires.' }
    },
    start_title: 'Prêt à commencer ?',
    start_text: 'Créez votre compte, puis votre première copropriété, SCI ou location. L\'aide montre les étapes.'
  },
  about: {
    text: 'Syncoop est un logiciel libre de gestion des copropriétés, des SCI à l’IR ou à l’IS et des locations en nom propre, meublées ou vides. Les agences peuvent combiner syndic, gestion locative et mise en location, répartir les portefeuilles et partager les comptes rendus de gestion dans un portail client.',
    license: 'Son code source est ouvert, sous licence AGPL : chacun peut le lire, l\'améliorer et l\'héberger.',
    limits: 'Il prépare les comptes, les documents et les montants des déclarations, mais ne remplace pas les conseils d\'un comptable ou d\'un avocat.',
    name: {
      title: 'Pourquoi « Syncoop » ?', word: 'syncope (n. f.)', faint: 'Malaise bref, fréquent à l\'ouverture d\'un appel de fonds.',
      letters: 'Disparition de lettres au milieu d’un mot, comme dans « syn(dicat) coop(ératif) », une copropriété gérée par ses propres copropriétaires. Ou par un syndic professionnel qui travaille en étroite coopération avec les copropriétaires.', saint: 'Se prononce presque « saint coop », patron des copropriétés. D\'où l\'auréole au-dessus de la maison.',
      cure: '(n. pr.) : le remède à la première, grâce à la deuxième, avec la bénédiction de la troisième.'
    }
  },
  notfound: {
    title: 'Petite syncope', text: 'Cette page n\'existe pas, ou plus. Rien n\'est perdu : vos données vont bien.', back: 'Revenir à soi, sur l\'accueil'
  },
  help: {
    intro: 'Les principales étapes, pour une copropriété, une SCI ou des locations en nom propre.',
    condo: 'Copropriété',
    sci: 'SCI',
    owner: 'Locations en nom propre',
    owner_title: 'Créer l\'activité',
    owner_text: 'Depuis votre tableau de bord, créez-la avec le nom des propriétaires, leurs parts et le régime fiscal : forfait ou réel. Il peut changer d\'une année à l\'autre.',
    furnished_title: 'Ajouter les biens, le mobilier et les baux',
    furnished_text: 'Ajoutez les biens, puis leur bail : vide, meublé, étudiant ou mobilité. L\'état des lieux d\'entrée contient l\'inventaire du mobilier.',
    seasonal_title: 'Enregistrer les locations saisonnières',
    seasonal_text: 'Ajoutez les revenus par séjour ou par relevé mensuel, avec la commission et la taxe de séjour. Les nuits d\'une résidence principale sont comptées, et le versement est préparé dans les opérations.',
    taxes_title: 'Préparer la fiscalité',
    taxes_text: 'Ajoutez les immobilisations des locations meublées (terrain, construction, mobilier). La page du résultat compare les deux régimes, et donne les montants des 2031 et 2033, ou de la 2044 pour les locations vides. Elle estime aussi l\'impôt sur une vente. Clôturez ensuite l\'exercice.',
    company_title: 'Créer la SCI',
    company_text: 'Depuis votre tableau de bord, créez la SCI avec son régime fiscal (IR ou IS), puis ajoutez ses associés, leurs parts et les gérants.',
    properties_title: 'Ajouter les biens et les baux',
    properties_text: 'Ajoutez les biens, puis un bail pour chaque locataire : loyer, charges, dépôt de garantie, et TVA s\'il y en a une.',
    rents_title: 'Suivre les loyers',
    rents_text: 'Les loyers sont appelés à chaque période. Enregistrez les paiements ou importez les relevés bancaires, puis remettez les quittances. Les impayés sont listés.',
    operations_title: 'Enregistrer les opérations',
    operations_text: 'Ajoutez les charges, les travaux, les emprunts et les impôts, à la main ou depuis la facture.',
    result_title: 'Préparer le résultat et les déclarations',
    result_text: 'La page du résultat donne les montants de la 2072 (IR) ou des 2065 et 2033 (IS), et la TVA. Les échéances ont leur propre page.',
    associates_title: 'Réunir les associés',
    associates_text: 'Préparez l\'assemblée annuelle sur les comptes, ses votes et son procès-verbal, et partagez les documents.'
  }
}

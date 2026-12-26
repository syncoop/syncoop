/** Presentation of the application: home page, about and help. */
export const en = {
  menu: { open: 'Open the menu', logout: 'Log out' },
  home: {
    entities: 'Condominiums, SCI and rentals',
    no_notification: 'No notification.',
    title: 'Manage your condominium, your SCI or your furnished rentals yourselves',
    catchMsg: 'Accounts, assemblies, rents, letters and taxes in one place, with the French rules built in. For volunteers, families and professionals who like transparency.',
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
      title: 'For furnished rentals in your own name',
      text: 'LMNP or LMP, alone or in joint ownership: the leases, the accounts and the taxes, without creating a company.',
      features: [
        'Flat rate (micro-BIC) and real expenses compared every year',
        'Depreciation of the property and the furniture, limited as the law asks, with the rest kept for later',
        'Figures of the 2031 and 2033, losses of the previous years, thresholds to watch',
        'Furnished, student and mobility leases, with the inventory of the furniture',
        'Tourist rentals: income by platform, commissions, nights, tourist tax and registration number',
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
      assistant: { title: 'AI assistants', text: 'If the site allows it, connect yours: it reads what you can read, and can prepare a task or an expense if you accept it. It never pays, votes or sends.' },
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
    start_text: 'Create your account, then your first condominium, SCI or furnished rental. The help shows the steps.'
  },
  about: {
    text: 'Syncoop is a free software to manage French condominiums and property companies (SCI), with income tax or corporate tax, and furnished rentals in one\'s own name. It covers the accounts, the assemblies, the rentals, the letters and the daily life.',
    license: 'Its source code is open, with the AGPL license: anybody can read it, improve it and host it.',
    limits: 'It prepares the accounts, the documents and the figures of the declarations, but does not replace the advice of an accountant or a lawyer.'
  },
  help: {
    intro: 'The main steps, for a condominium, an SCI or furnished rentals.',
    condo: 'Condominium',
    sci: 'SCI',
    owner: 'Furnished rentals',
    owner_title: 'Create the activity',
    owner_text: 'From your dashboard, create it with the names of the owners, their parts and the tax regime: flat rate or real expenses. It can change from one year to the next.',
    furnished_title: 'Add the properties, the furniture and the leases',
    furnished_text: 'Add the properties, then their lease: furnished, student or mobility. The entry inspection has the inventory of the furniture.',
    seasonal_title: 'Record the tourist rentals',
    seasonal_text: 'Add the income by stay or by monthly statement, with the commission and the tourist tax. The nights of a main home are counted, and the payment is prepared in the operations.',
    taxes_title: 'Prepare the taxes',
    taxes_text: 'Add the fixed assets (land, building, furniture). The page of the result compares both regimes, and gives the figures of the 2031 and 2033. Then close the year.',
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
  home: {
    entities: 'Copropriétés, SCI et locations',
    no_notification: 'Aucune notification.',
    title: 'Gérez vous-mêmes votre copropriété, votre SCI ou vos locations meublées',
    catchMsg: 'Comptes, assemblées, loyers, courriers et fiscalité au même endroit, avec les règles françaises intégrées. Pour les bénévoles, les familles et les professionnels qui aiment la transparence.',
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
      title: 'Pour les meublés en nom propre',
      text: 'LMNP ou LMP, seul ou en indivision : les baux, les comptes et la fiscalité, sans créer de société.',
      features: [
        'Forfait (micro-BIC) et régime réel comparés chaque année',
        'Amortissement du bien et du mobilier, limité comme le veut la loi, avec le report du reste',
        'Montants des 2031 et 2033, déficits antérieurs, seuils à surveiller',
        'Baux meublés, étudiants et mobilité, avec l\'inventaire du mobilier',
        'Locations saisonnières : revenus par plateforme, commissions, nuits, taxe de séjour et numéro d\'enregistrement',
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
      assistant: { title: 'Assistants IA', text: 'Si le site le permet, connectez le vôtre : il lit ce que vous pouvez lire, et peut préparer une tâche ou une dépense si vous l\'acceptez. Il ne paie, ne vote et n\'envoie jamais.' },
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
    start_text: 'Créez votre compte, puis votre première copropriété, SCI ou location meublée. L\'aide montre les étapes.'
  },
  about: {
    text: 'Syncoop est un logiciel libre pour gérer les copropriétés et les sociétés civiles immobilières (SCI), à l\'impôt sur le revenu ou sur les sociétés, et les locations meublées en nom propre. Il couvre les comptes, les assemblées, les locations, les courriers et la vie courante.',
    license: 'Son code source est ouvert, sous licence AGPL : chacun peut le lire, l\'améliorer et l\'héberger.',
    limits: 'Il prépare les comptes, les documents et les montants des déclarations, mais ne remplace pas les conseils d\'un comptable ou d\'un avocat.'
  },
  help: {
    intro: 'Les principales étapes, pour une copropriété, une SCI ou des locations meublées.',
    condo: 'Copropriété',
    sci: 'SCI',
    owner: 'Locations meublées',
    owner_title: 'Créer l\'activité',
    owner_text: 'Depuis votre tableau de bord, créez-la avec le nom des propriétaires, leurs parts et le régime fiscal : forfait ou réel. Il peut changer d\'une année à l\'autre.',
    furnished_title: 'Ajouter les biens, le mobilier et les baux',
    furnished_text: 'Ajoutez les biens, puis leur bail : meublé, étudiant ou mobilité. L\'état des lieux d\'entrée contient l\'inventaire du mobilier.',
    seasonal_title: 'Enregistrer les locations saisonnières',
    seasonal_text: 'Ajoutez les revenus par séjour ou par relevé mensuel, avec la commission et la taxe de séjour. Les nuits d\'une résidence principale sont comptées, et le versement est préparé dans les opérations.',
    taxes_title: 'Préparer la fiscalité',
    taxes_text: 'Ajoutez les immobilisations (terrain, construction, mobilier). La page du résultat compare les deux régimes, et donne les montants des 2031 et 2033. Clôturez ensuite l\'exercice.',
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

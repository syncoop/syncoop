/** Texts about the furnished and the tourist rentals, in a company or for an owner in their own name. */
const en = {
  sci: {
    lease_help: 'The rents are called every month. A property which is not a dwelling can have VAT if the company declares it.',
    kind: {
      title: 'Kind of lease',
      empty: 'Unfurnished', empty_help: 'Main home of the tenant, for three years, or six years for a company.',
      furnished: 'Furnished', furnished_help: 'Main home of the tenant, for one year, renewed tacitly.',
      student: 'Furnished, for a student', student_help: 'Nine months at most, without renewal.',
      mobility: 'Mobility lease', mobility_help: 'Furnished, from one to ten months, for a tenant in training, studying or on a mission. No deposit, no revision and no settlement of the charges.',
      commercial: 'Commercial', commercial_help: 'For a shop, an office or a workshop.',
      other: 'Other', other_help: 'Second home, housing for a company, parking... Its rules are the ones of the contract: Syncoop does not write it.',
      is_furnished: 'Rented with furniture',
      deposit_empty: 'At most one month of rent without charges.', deposit_furnished: 'At most two months of rent without charges.', deposit_student: 'At most two months of rent without charges.',
      flatcharges: 'Charges with a fixed amount', flatcharges_help: 'Never settled. Only for a furnished dwelling, a shared home, or a free contract.', flat: 'Charges (fixed amount)'
    },
    category: {
      seasonal_payout: 'Payment of the tourist rentals', seasonal_refund: 'Refund of tourist rentals', owner_in: 'Personal money added', owner_out: 'Money taken by the owner', fees: 'Accounting and legal fees',
      platform_fees: 'Commission of a platform', services: 'Cleaning, linen, reception', furniture: 'Purchase of furniture', tourist_tax: 'Tourist tax paid to the city'
    },
    assets: { component_furniture: 'Furniture' },
    letters: {
      field_years_help: 'Unfurnished: six years for a company, three years for an SCI between relatives up to the fourth degree or for a person. Furnished: one year.',
      field_reason: 'Reason of the mobility lease',
      reason_training: 'Vocational training', reason_studies: 'Higher education', reason_apprentice: 'Apprenticeship', reason_internship: 'Internship', reason_volunteer: 'Civic service', reason_transfer: 'Professional transfer', reason_mission: 'Temporary mission'
    },
    inspections: { furniture: 'Inventory of the furniture' },
    deadlines: { return_2031: 'Returns 2031 and 2033, year {label}', return_2042: 'Income tax return of the owners (2042 C PRO), year {label}', cfe: 'Business property tax (CFE)' },
    accounts: {
      close_help_bic: 'The depreciation is recorded, and the part above the limit is kept for the next years. The operations of the year will not change anymore. Have the accounts checked first.',
      close_help_micro: 'With the flat rate, no depreciation is recorded. The operations of the year will not change anymore, and the next year starts with the balances.'
    },
    owner: {
      short: 'Furnished rentals (own name)',
      new: { title: 'New furnished rental in your own name', description: 'Manage the leases, the accounts and the tax results of furnished rentals without a company (LMNP or LMP).' },
      help: 'For furnished rentals only, alone or in joint ownership. The income of unfurnished rentals in your own name is not handled.',
      name: 'Name of the activity', manager: 'Name of the owner', manager_help: 'As written in the leases and the receipts, with all the owners in joint ownership.',
      owners: 'Owners', owners_help: 'With their part of the property, such as 50 and 50. With the email address of an existing account, an owner can connect and see everything. Otherwise, only their name is needed.',
      address: 'Address of the owner',
      real: 'Real expenses: charges and depreciation', micro: 'Flat rate (micro-BIC)', micro_help: 'The flat rate deducts a part of the receipts, without any expense. The choice can change from one year to the next, until the year is closed.',
      professional: 'Professional owner (LMP)', professional_help: 'When the household receives more than 23,000 € a year, and more than its other earned income. The deficits then reduce the whole income.',
      previouslosses: 'Losses of the previous years', previousdeferred: 'Depreciation kept from the previous years', previous_help: 'Before the first year in Syncoop, as in the last tax return.'
    },
    furnished: {
      title: 'Taxes', used: 'Regime used', noyear: 'There is no accounting year for this year.',
      micro_title: 'Flat rate (micro-BIC)', real_title: 'Real expenses',
      long: 'Rents', classified: 'Classified tourist rentals', tourism: 'Tourist rentals without classification', allowance: 'Flat allowance',
      rents: 'Rents and charges invoiced', charges: 'Expenses of the properties', others: 'Other income and expenses', depreciation: 'Depreciation of the year', previousdeferred: 'Depreciation kept from the previous years',
      limit: 'Limit of the depreciation', deducted: 'Depreciation deducted', deferred: 'Depreciation kept for later', profit: 'Result before the previous losses', usedlosses: 'Previous losses used', taxable: 'Taxable result',
      deficits: 'Losses to use on the next furnished rentals, during ten years: {list}',
      notice: 'Prepared from the confirmed operations, to fill in the returns: Syncoop does not send them. The sale of a property is declared separately. The social contributions are not calculated.',
      micro_refused: 'The receipts of the two previous years were above the limits: the flat rate is not possible for this year.',
      micro_over: 'The receipts are above a limit of the flat rate ({limit} in total, {tourism} for the tourist rentals without classification). It is lost after two years in a row.',
      noassets: 'There is no fixed asset yet: without them, the real expenses do not include any depreciation.',
      professional: 'The receipts are above {limit}: the activity becomes professional if they are also above the other earned income of the household. Check it with an accountant.',
      share: 'Furnished rentals: {share} of the receipts of the year, {average} on average with the three previous years.',
      share_none: 'There is none this year.', share_ok: 'The limit is 10%.', share_close: 'The limit of 10% is close: beyond it, the company can be subject to the corporate tax.',
      share_average: 'The year is above 10%, but the average is not: the company keeps the income tax.', share_exceeded: 'The limit of 10% is exceeded: the company can be subject to the corporate tax. Ask an accountant.',
      commercial: 'Furnished rentals', commercial_receipts: 'Receipts', commercial_expenses: 'Expenses', commercial_result: 'Result before depreciation',
      commercial_help: 'This income is not a property income: it is declared apart, as commercial profits (BIC), by each associate for their part. Ask an accountant which form to use.'
    },
    seasonal: {
      title: 'Tourist rentals', help: 'The income, the nights and the tourist tax, for the accounts and the declarations. The bookings and the guests stay on your platforms.',
      add: 'Add an income', add_help: 'One line by stay, or by statement of a platform, such as one for each month. The income counts for the year of its last day.',
      list: 'Income of the year', empty: 'There is no income for this year.', noproperty: 'Add a dwelling to the properties first.',
      by_property: 'By property', by_source: 'By platform', source: 'Platform', source_help: 'Such as Airbnb, Booking, or direct.',
      nights: 'Nights', gross: 'Price of the nights', cleaning: 'Cleaning and services', commission: 'Commission', commission_help: 'Kept by the platform.', touristtax: 'Tourist tax', touristtax_help: 'Only what you receive and pay to the city yourself. Leave it empty when the platform pays it.',
      net: 'Received', average: 'By night', occupancy: 'Occupancy', paydate: 'Date of payment on the account', expected: 'Still expected', taxdue: 'Tourist tax to pay',
      over: '{label}: the limit of {limit} nights by year for a main home is exceeded.', missing: '{label}: the registration number is missing. Many cities ask for it, and the platforms show it.',
      tourist: 'Rented to tourists', number: 'Registration number', number_help: '13 characters, given by the city or the national service.', classifieduntil: 'Classified until', classifieduntil_help: 'Only with a classification (stars). It changes the flat rate and the tourist tax.',
      mainhome: 'Main home of the owner', limit: 'Nights allowed by year', limit_help: '120, or less when the city decided it (90 at the lowest).'
    },
    wording_owner: {
      menu: { condodetails: 'Activity' },
      condo: { title: 'Furnished rentals', notifications: 'Notifications of the rentals' },
      estate: { owner: 'Owner' },
      message: { global: 'Messages', sendcondo: 'Send a message to all the owners' },
      sci: {
        name: 'Name of the activity', company: 'Activity', manager: 'Name of the owner', address: 'Address of the owner', associates: 'Owners', associate: 'Owner', associate_add: 'Add an owner', move: 'Change the parts', moves: 'History of the parts', shares: 'Parts',
        associates_help: 'With the email address of an existing account, the owner can connect and see everything. Otherwise, only their name is needed.',
        move_help: 'Sale or donation of a part. Leave the seller empty for new parts.', property_help: 'Leave it empty for the expenses of the whole activity.',
        lease_help: 'The rents are called every month. The tourist rentals have their own page.',
        forms: { help: 'Help to fill in the forms 2031 and 2033, in whole euros. Check the numbers of the boxes on the forms of the year. They must be sent electronically, from the professional account of the tax website or by an accountant.' },
        assets: { help: 'The properties and the furniture, by component: each one is depreciated over its own duration, except the land. The total must be the price of the purchases, works and furniture.' },
        opening: { help: 'For an activity which existed before its first year here: its situation on {date}. The rents which were not paid before this date are not included.' }
      },
      task: { sci_shares: 'Fill in the parts of the owners' },
      guide: { steps: { associates: 'Add the owners' } }
    }
  },
  task: {
    sci_return_2031: 'Send the tax returns 2031 and 2033 ({label})', sci_cfe: 'Pay the business property tax (CFE)', sci_furnished: 'Furnished rentals close to 10% of the receipts, or above ({label})',
    season_nights: 'Nights close to the yearly limit, or above: {label} ({count})', season_number: 'Add the registration number of the tourist rental: {label}', season_tax: 'Pay the tourist tax of {label}'
  },
  error: {
    codes: {
      lease_kind: 'This kind of lease is not possible for this property.', lease_bic: 'An owner in their own name only has furnished rentals here.',
      lease_duration: 'The length is not possible: nine months at most for a student, and from one to ten months for a mobility lease.', lease_mobility: 'The rent of a mobility lease is not revised.',
      charges_flat: 'The charges of a mobility lease have a fixed amount. For an unfurnished dwelling, it is only possible with several tenants.', settlement_flat: 'The charges with a fixed amount are not settled.',
      season_property: 'Only a dwelling is rented to tourists.', season_dates: 'There are more nights than days, or the period is not over.', season_amounts: 'The price is missing, or the commission is higher than it.',
      season_used: 'The payment of this income is already confirmed: remove it from the operations first.'
    }
  }
}

const fr = {
  sci: {
    lease_help: 'Les loyers sont appelés chaque mois. Un bien qui n\'est pas un logement peut être soumis à la TVA si la société la déclare.',
    kind: {
      title: 'Type de bail',
      empty: 'Vide', empty_help: 'Résidence principale du locataire, pour trois ans, ou six ans pour une société.',
      furnished: 'Meublé', furnished_help: 'Résidence principale du locataire, pour un an, reconduit tacitement.',
      student: 'Meublé étudiant', student_help: 'Neuf mois au plus, sans reconduction.',
      mobility: 'Bail mobilité', mobility_help: 'Meublé, d\'un à dix mois, pour un locataire en formation, en études ou en mission. Sans dépôt de garantie, ni révision, ni régularisation des charges.',
      commercial: 'Commercial', commercial_help: 'Pour une boutique, un bureau ou un atelier.',
      other: 'Autre', other_help: 'Résidence secondaire, logement de société, parking... Ses règles sont celles du contrat : Syncoop ne le rédige pas.',
      is_furnished: 'Loué avec des meubles',
      deposit_empty: 'Au plus un mois de loyer hors charges.', deposit_furnished: 'Au plus deux mois de loyer hors charges.', deposit_student: 'Au plus deux mois de loyer hors charges.',
      flatcharges: 'Charges au forfait', flatcharges_help: 'Jamais régularisées. Seulement pour un meublé, une colocation ou un contrat libre.', flat: 'Charges (forfait)'
    },
    category: {
      seasonal_payout: 'Versement des locations saisonnières', seasonal_refund: 'Remboursement de locations saisonnières', owner_in: 'Apport personnel', owner_out: 'Prélèvement du propriétaire', fees: 'Honoraires comptables et juridiques',
      platform_fees: 'Commission d\'une plateforme', services: 'Ménage, linge, accueil', furniture: 'Achat de mobilier', tourist_tax: 'Taxe de séjour reversée à la commune'
    },
    assets: { component_furniture: 'Mobilier' },
    letters: {
      field_years_help: 'Vide : six ans pour une société, trois ans pour une SCI entre parents jusqu\'au quatrième degré ou pour une personne. Meublé : un an.',
      field_reason: 'Motif du bail mobilité',
      reason_training: 'Formation professionnelle', reason_studies: 'Études supérieures', reason_apprentice: 'Contrat d\'apprentissage', reason_internship: 'Stage', reason_volunteer: 'Service civique', reason_transfer: 'Mutation professionnelle', reason_mission: 'Mission temporaire'
    },
    inspections: { furniture: 'Inventaire du mobilier' },
    deadlines: { return_2031: 'Déclarations 2031 et 2033, année {label}', return_2042: 'Déclaration de revenus des propriétaires (2042 C PRO), année {label}', cfe: 'Cotisation foncière des entreprises (CFE)' },
    accounts: {
      close_help_bic: 'Les amortissements sont enregistrés, et la part au-dessus de la limite est gardée pour les années suivantes. Les opérations de l\'exercice ne changeront plus. Faites vérifier les comptes avant.',
      close_help_micro: 'Au forfait, aucun amortissement n\'est enregistré. Les opérations de l\'exercice ne changeront plus, et le suivant commence avec les soldes.'
    },
    owner: {
      short: 'Meublé en nom propre',
      new: { title: 'Nouvelle location meublée en nom propre', description: 'Gérer les baux, les comptes et les résultats fiscaux de locations meublées sans société (LMNP ou LMP).' },
      help: 'Pour des locations meublées seulement, seul ou en indivision. Les revenus de locations vides en nom propre ne sont pas gérés.',
      name: 'Nom de l\'activité', manager: 'Nom du propriétaire', manager_help: 'Tel qu\'écrit dans les baux et les quittances, avec tous les propriétaires en cas d\'indivision.',
      owners: 'Propriétaires', owners_help: 'Avec leur part du bien, par exemple 50 et 50. Avec l\'adresse e-mail d\'un compte existant, un propriétaire peut se connecter et tout consulter. Sinon, seul son nom est nécessaire.',
      address: 'Adresse du propriétaire',
      real: 'Régime réel : charges et amortissements', micro: 'Forfait (micro-BIC)', micro_help: 'Le forfait déduit une part des recettes, sans aucune dépense. Le choix peut changer d\'une année à l\'autre, jusqu\'à la clôture de l\'exercice.',
      professional: 'Loueur professionnel (LMP)', professional_help: 'Quand le foyer reçoit plus de 23 000 € par an, et plus que ses autres revenus d\'activité. Les déficits réduisent alors le revenu global.',
      previouslosses: 'Déficits des années précédentes', previousdeferred: 'Amortissements reportés des années précédentes', previous_help: 'Avant le premier exercice dans Syncoop, comme dans la dernière déclaration.'
    },
    furnished: {
      title: 'Fiscalité', used: 'Régime choisi', noyear: 'Il n\'y a pas d\'exercice comptable pour cette année.',
      micro_title: 'Forfait (micro-BIC)', real_title: 'Régime réel',
      long: 'Loyers', classified: 'Meublés de tourisme classés', tourism: 'Meublés de tourisme non classés', allowance: 'Abattement forfaitaire',
      rents: 'Loyers et charges facturés', charges: 'Charges des biens', others: 'Autres produits et charges', depreciation: 'Amortissements de l\'année', previousdeferred: 'Amortissements reportés des années précédentes',
      limit: 'Limite des amortissements', deducted: 'Amortissements déduits', deferred: 'Amortissements à reporter', profit: 'Résultat avant les déficits antérieurs', usedlosses: 'Déficits antérieurs utilisés', taxable: 'Résultat imposable',
      deficits: 'Déficits à utiliser sur les prochaines locations meublées, pendant dix ans : {list}',
      notice: 'Préparé à partir des opérations confirmées, pour remplir les déclarations : Syncoop ne les envoie pas. La vente d\'un bien se déclare à part. Les cotisations sociales ne sont pas calculées.',
      micro_refused: 'Les recettes des deux années précédentes dépassaient les plafonds : le forfait n\'est pas possible pour cette année.',
      micro_over: 'Les recettes dépassent un plafond du forfait ({limit} au total, {tourism} pour les meublés de tourisme non classés). Il est perdu après deux années de suite.',
      noassets: 'Il n\'y a pas encore d\'immobilisation : sans elles, le régime réel ne compte aucun amortissement.',
      professional: 'Les recettes dépassent {limit} : l\'activité devient professionnelle si elles dépassent aussi les autres revenus d\'activité du foyer. Vérifiez-le avec un expert-comptable.',
      share: 'Locations meublées : {share} des recettes de l\'année, {average} en moyenne avec les trois années précédentes.',
      share_none: 'Il n\'y en a pas cette année.', share_ok: 'La limite est de 10 %.', share_close: 'La limite de 10 % est proche : au-delà, la société peut relever de l\'impôt sur les sociétés.',
      share_average: 'L\'année dépasse 10 %, mais pas la moyenne : la société reste à l\'impôt sur le revenu.', share_exceeded: 'La limite de 10 % est dépassée : la société peut relever de l\'impôt sur les sociétés. Consultez un expert-comptable.',
      commercial: 'Locations meublées', commercial_receipts: 'Recettes', commercial_expenses: 'Dépenses', commercial_result: 'Résultat avant amortissements',
      commercial_help: 'Ces revenus ne sont pas des revenus fonciers : ils se déclarent à part, en bénéfices industriels et commerciaux (BIC), par chaque associé pour sa part. Demandez à un expert-comptable quel formulaire utiliser.'
    },
    seasonal: {
      title: 'Locations saisonnières', help: 'Les revenus, les nuits et la taxe de séjour, pour les comptes et les déclarations. Les réservations et les voyageurs restent sur vos plateformes.',
      add: 'Ajouter un revenu', add_help: 'Une ligne par séjour, ou par relevé de plateforme, par exemple un par mois. Le revenu compte pour l\'année de son dernier jour.',
      list: 'Revenus de l\'année', empty: 'Il n\'y a pas de revenu pour cette année.', noproperty: 'Ajoutez d\'abord un logement dans les biens.',
      by_property: 'Par bien', by_source: 'Par plateforme', source: 'Plateforme', source_help: 'Par exemple Airbnb, Booking ou en direct.',
      nights: 'Nuits', gross: 'Prix des nuits', cleaning: 'Ménage et services', commission: 'Commission', commission_help: 'Gardée par la plateforme.', touristtax: 'Taxe de séjour', touristtax_help: 'Seulement ce que vous recevez et reversez vous-même à la commune. Laissez vide si la plateforme la reverse.',
      net: 'Reçu', average: 'Par nuit', occupancy: 'Occupation', paydate: 'Date du versement sur le compte', expected: 'Encore attendu', taxdue: 'Taxe de séjour à reverser',
      over: '{label} : la limite de {limit} nuits par an pour une résidence principale est dépassée.', missing: '{label} : il manque le numéro d\'enregistrement. De nombreuses communes le demandent, et les plateformes l\'affichent.',
      tourist: 'Loué à des touristes', number: 'Numéro d\'enregistrement', number_help: '13 caractères, donnés par la commune ou le service national.', classifieduntil: 'Classé jusqu\'au', classifieduntil_help: 'Seulement avec un classement (étoiles). Il change le forfait et la taxe de séjour.',
      mainhome: 'Résidence principale du propriétaire', limit: 'Nuits autorisées par an', limit_help: '120, ou moins si la commune l\'a décidé (90 au plus bas).'
    },
    wording_owner: {
      menu: { condodetails: 'Activité' },
      condo: { title: 'Locations meublées', notifications: 'Notifications des locations' },
      estate: { owner: 'Propriétaire' },
      message: { global: 'Messages', sendcondo: 'Envoyer un message à tous les propriétaires' },
      sci: {
        name: 'Nom de l\'activité', company: 'Activité', manager: 'Nom du propriétaire', address: 'Adresse du propriétaire', associates: 'Propriétaires', associate: 'Propriétaire', associate_add: 'Ajouter un propriétaire', move: 'Modifier les parts', moves: 'Historique des parts', shares: 'Parts',
        associates_help: 'Avec l\'adresse e-mail d\'un compte existant, le propriétaire peut se connecter et tout consulter. Sinon, seul son nom est nécessaire.',
        move_help: 'Vente ou donation d\'une part. Laissez le cédant vide pour de nouvelles parts.', property_help: 'À laisser vide pour les dépenses de toute l\'activité.',
        lease_help: 'Les loyers sont appelés chaque mois. Les locations saisonnières ont leur propre page.',
        forms: { help: 'Aide pour remplir les formulaires 2031 et 2033, en euros entiers. Vérifiez les numéros des cases sur les formulaires de l\'année. Ils s\'envoient par voie électronique, depuis l\'espace professionnel du site des impôts ou par un expert-comptable.' },
        assets: { help: 'Les biens et le mobilier, par composant : chacun est amorti sur sa propre durée, sauf le terrain. Le total doit être le prix des achats, des travaux et du mobilier.' },
        opening: { help: 'Pour une activité qui existait avant son premier exercice ici : sa situation au {date}. Les loyers qui n\'étaient pas payés avant cette date ne sont pas repris.' }
      },
      task: { sci_shares: 'Compléter les parts des propriétaires' },
      guide: { steps: { associates: 'Ajouter les propriétaires' } }
    }
  },
  task: {
    sci_return_2031: 'Envoyer les déclarations 2031 et 2033 ({label})', sci_cfe: 'Payer la cotisation foncière des entreprises (CFE)', sci_furnished: 'Locations meublées proches de 10 % des recettes, ou au-delà ({label})',
    season_nights: 'Nuits proches de la limite annuelle, ou au-delà : {label} ({count})', season_number: 'Ajouter le numéro d\'enregistrement du meublé de tourisme : {label}', season_tax: 'Reverser la taxe de séjour de {label}'
  },
  error: {
    codes: {
      lease_kind: 'Ce type de bail n\'est pas possible pour ce bien.', lease_bic: 'Un propriétaire en nom propre n\'a que des locations meublées ici.',
      lease_duration: 'La durée n\'est pas possible : neuf mois au plus pour un étudiant, et d\'un à dix mois pour un bail mobilité.', lease_mobility: 'Le loyer d\'un bail mobilité n\'est pas révisé.',
      charges_flat: 'Les charges d\'un bail mobilité sont au forfait. Pour un logement vide, c\'est seulement possible avec plusieurs locataires.', settlement_flat: 'Les charges au forfait ne sont pas régularisées.',
      season_property: 'Seul un logement se loue à des touristes.', season_dates: 'Il y a plus de nuits que de jours, ou la période n\'est pas terminée.', season_amounts: 'Il manque le prix, ou la commission est plus élevée que lui.',
      season_used: 'Le versement de ce revenu est déjà confirmé : retirez-le d\'abord des opérations.'
    }
  }
}

export default { en, fr }

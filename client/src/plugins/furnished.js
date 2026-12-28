/** Texts about the furnished and the tourist rentals, in a company or for an owner in their own name, with their other rentals and their sales. */
const en = {
  sci: {
    lease_help: 'The rents are called every month. A property which is not a dwelling can have VAT if the company declares it.',
    kind: {
      title: 'Kind of lease',
      empty: 'Unfurnished', empty_help: 'Main home of the tenant, for three years, or six years for a company.',
      furnished: 'Furnished', furnished_help: 'Main home of the tenant, for one year, renewed tacitly.',
      student: 'Furnished, for a student', student_help: 'Nine months at most, without renewal.',
      mobility: 'Mobility lease', mobility_help: 'Furnished, from one to ten months, for a tenant in training, studying or on a mission. No deposit, no revision and no settlement of the charges.',
      commercial: 'Commercial', commercial_help: 'For a shop, a craft or an industry, at least nine years. An office can choose it too.',
      professional: 'Professional', professional_help: 'For a liberal profession, such as a doctor, a lawyer or an architect: at least six years.',
      shortterm: 'Short commercial lease', shortterm_help: 'A shop for three years at most in total, without right of renewal (article L. 145-5 of the commercial code).',
      parking: 'Parking space or garage', parking_help: 'Free duration and notice. Not for a space rented to the tenant of a dwelling of the same owner: it follows the lease of the dwelling.',
      other: 'Other', other_help: 'Second home, housing for a company, storage, land... Its rules are the ones of the contract. Not for the main home of the tenant, nor for land rented to a farmer: choose the rural lease.',
      rural: 'Rural lease', rural_help: 'Land or buildings rented to a farmer, for nine years at least. Syncoop follows the rents and the index, but does not write the contract.',
      is_furnished: 'Rented with furniture', is_furnished_help: 'Also for a parking space rented with a furnished dwelling: their income is declared together.',
      deposit_empty: 'At most one month of rent without charges.', deposit_furnished: 'At most two months of rent without charges.', deposit_student: 'At most two months of rent without charges.', deposit_commercial: 'At most three months of rent for a shop or a craft (law of May 26th, 2026).',
      flatcharges: 'Charges with a fixed amount', flatcharges_help: 'Never settled. Only for a furnished dwelling, a shared home, or a free contract.', flat: 'Charges (fixed amount)'
    },
    category: {
      seasonal_payout: 'Payment of the tourist rentals', seasonal_refund: 'Refund of tourist rentals', owner_in: 'Personal money added', owner_out: 'Money taken by the owner', fees: 'Accounting and legal fees',
      platform_fees: 'Commission of a platform', services: 'Cleaning, linen, reception', furniture: 'Purchase of furniture', tourist_tax: 'Tourist tax paid to the city', social_contributions: 'Social contributions of the owner (URSSAF)'
    },
    assets: { component_furniture: 'Furniture' },
    letters: {
      field_years_help: 'Unfurnished: six years for a company, three years for an SCI between relatives up to the fourth degree or for a person. Furnished: one year.',
      field_reason: 'Reason of the mobility lease',
      reason_training: 'Vocational training', reason_studies: 'Higher education', reason_apprentice: 'Apprenticeship', reason_internship: 'Internship', reason_volunteer: 'Civic service', reason_transfer: 'Professional transfer', reason_mission: 'Temporary mission'
    },
    inspections: { furniture: 'Inventory of the furniture' },
    deadlines: { return_2031: 'Returns 2031 and 2033, year {label}', return_2042: 'Income tax return of the owners, furnished rentals (2042 C PRO), year {label}', cfe: 'Business property tax (CFE)' },
    accounts: {
      close_help_bic: 'The depreciation is recorded, and the part above the limit is kept for the next years. The operations of the year will not change anymore. Have the accounts checked first.',
      close_help_micro: 'With the flat rate, no depreciation is recorded. The operations of the year will not change anymore, and the next year starts with the balances.'
    },
    owner: {
      short: 'Rentals (own name)',
      new: { title: 'New rental in your own name', description: 'Manage the leases, the accounts and the tax results of furnished (LMNP or LMP) and unfurnished rentals, without a company.' },
      help: 'For furnished and unfurnished rentals, alone or in joint ownership. Their taxes are different: the expenses are divided according to how each property is rented.',
      name: 'Name of the activity', manager: 'Name of the owner', manager_help: 'As written in the leases and the receipts, with all the owners in joint ownership.',
      owners: 'Owners', owners_help: 'With their part of the property, such as 50 and 50. With the email address of an existing account, an owner can connect and see everything. Otherwise, only their name is needed.',
      address: 'Address of the owner',
      siren_help: 'Optional. Furnished rentals have to be registered, which gives this number, asked by their tax return. Unfurnished rentals do not need it.',
      real: 'Real expenses: charges and depreciation', micro: 'Flat rate (micro-BIC)', micro_help: 'For the furnished rentals. The flat rate deducts a part of the receipts, without any expense. The choice can change from one year to the next, until the year is closed.',
      professional: 'Professional owner (LMP)', professional_help: 'When the household receives more than 23,000 € a year, and more than its other earned income. The deficits then reduce the whole income.',
      previousproperty: 'Deficits of the unfurnished rentals of the previous years', previousproperty_help: 'Still to use on the property income, before the first year in Syncoop.',
      previouslosses: 'Losses of the previous years', previousdeferred: 'Depreciation kept from the previous years', previous_help: 'Before the first year in Syncoop, as in the last tax return.'
    },
    furnished: {
      title: 'Furnished rentals', nofurnished: 'There is no furnished rental for this year.', used: 'Regime used', noyear: 'There is no accounting year for this year.',
      micro_title: 'Flat rate (micro-BIC)', real_title: 'Real expenses',
      long: 'Rents', classified: 'Classified tourist rentals', tourism: 'Tourist rentals without classification', allowance: 'Flat allowance',
      rents: 'Rents and charges invoiced', charges: 'Expenses of the properties', others: 'Other income and expenses', depreciation: 'Depreciation of the year', previousdeferred: 'Depreciation kept from the previous years',
      limit: 'Limit of the depreciation', deducted: 'Depreciation deducted', deferred: 'Depreciation kept for later', profit: 'Result before the previous losses', usedlosses: 'Previous losses used', taxable: 'Taxable result',
      deficits: 'Losses to use on the next furnished rentals, during ten years: {list}',
      notice: 'Prepared from the confirmed operations, to fill in the returns: Syncoop does not send them. The sale of a property is declared separately, by the notary.',
      split: 'Only the furnished rentals are counted here. What is about the unfurnished properties is in the property income.',
      reform: 'The finance act for 2027 may limit the depreciation of the furnished rentals. This calculation still follows the rules of 2026: check it with an accountant.',
      social: 'Social levies and contributions', levies: 'Social levies ({rate}, estimate)', contributions: 'Contributions recorded in the operations',
      social_none: 'With {limit} of receipts at most, there are only the social levies, collected with the income tax.',
      social_compare: 'The receipts are above {limit}. If they are also above the other earned income of the household, contributions replace the social levies: ask the URSSAF, and record what it calls in the operations.',
      social_due: 'Contributions are due, instead of the social levies: the owner is professional, or the tourist rentals are above {limit}. The URSSAF calculates them: record its calls in the operations.',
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
    unfurnished: {
      title: 'Unfurnished rentals (form 2044)', none: 'There is no unfurnished rental for this year.', owner: 'Taxes of {name}',
      micro: 'Flat rate (micro-foncier)', real: 'Real expenses',
      gross: 'Gross income', allowance: 'Flat allowance of 30%', expenses: 'Expenses', interests: 'Loan interest and insurance', profit: 'Income or deficit of the year', useddeficits: 'Deficits of the previous years used',
      global: 'Deficit used on the whole income', taxable: 'Taxable income', social: 'Social levies ({rate}, estimate)',
      deficits: 'Deficits to use on the next property incomes, during ten years: {list}',
      notice: 'Prepared from the confirmed operations, to fill in the returns: Syncoop does not send them. Check the numbers of the lines on the form of the year. The limits are for the whole household: add the other property incomes. A deficit used on the whole income is lost if the property is not rented until the end of the third year after it.',
      regime: 'Tax regime of the year', regime_auto: 'Flat rate under the limit', regime_micro: 'Flat rate', regime_real: 'Real expenses',
      regime_help: 'Under {limit} of yearly income, the flat rate applies by itself. The real expenses are a choice for three years.',
      refused: 'An owner is above {limit}: the flat rate is not possible for them.',
      energyworks: 'Works for the energy', energyworks_help: 'Part of the works which improves an energy class E, F or G to D at least, paid until the end of 2027. It increases the limit of the deficit used on the whole income, up to 21,400 €.',
      unassigned: 'Some expenses have no property: they are divided between the furnished and the unfurnished rentals according to the receipts. Give them a property to be more precise.',
      forms: 'Only the furnished rentals are included.'
    },
    gains: {
      title: 'Capital gains', estimate: 'Estimate', simulate: 'Simulate a sale', empty: 'Add a property first.',
      help: 'Estimate of the taxes on the sale of each property. The notary calculates the real ones, declares them and pays them with the price. The common exemptions, such as the main home, are chosen for each owner: check their conditions with the notary.',
      simulate_help: 'What is left empty comes from the accounts.',
      professional: 'A professional owner (LMP) has other rules for the gains, with their own exemptions. They are not estimated here: ask an accountant before a sale.',
      missing: 'Fill in: {list}.', purchasedate: 'date of purchase', proposal: 'In the accounts: {amount} €.',
      price: 'Price of sale', price_help: 'Without the furniture.', saledate: 'Date of the sale', salecosts: 'Costs of the seller', salecosts_help: 'Such as the diagnosis reports, and the agency when the seller pays it.',
      purchase: 'Price of purchase', purchasecosts: 'Costs of the purchase', purchasecosts_help: 'Notary, registration fees. The flat amount of 7.5% is used when it is better.',
      works: 'Works', works_help: 'Done by companies, with their invoices, and not already deducted from the income. The flat amount of 15% is used when it is better, after five years.',
      depreciation: 'Depreciation already deducted', depreciation_help: 'Added back to the gain since February 15th, 2025, without the one of the furniture.', flat: 'flat amount',
      residence: 'In a residence for students, older people or care', residence_help: 'The depreciation is then not added back. The conditions have to be checked with the notary.',
      gain: 'Gross gain', taxable: 'Taxable for the income tax, after {years} years (−{rate}%)', income: 'Income tax (19%)', socialbase: 'Taxable for the social levies (−{rate}%)', social: 'Social levies (17.2%)', surtax: 'Tax on the high gains', total: 'Total',
      exempt: 'No tax: the price does not exceed 15,000 € by owner.', loss: 'No tax: there is no gain. A loss is not deducted from anything.',
      exempted: 'Exempted part of the gain', exemptions: 'Exemptions', exemption: 'Exemption', exemption_person: 'Owner or associate', exemption_rate: 'Part (%), all if empty',
      exemption_help: 'An exemption is only for the share of the person who has a right to it, such as a main home, a first sale or a low income.',
      exemption_home: 'Main home', exemption_home_help: 'they live there on the day of the sale, or left less than about a year ago without letting it. An associate lives there for free. When it is only a part of the property, fill in this part.',
      exemption_first: 'First sale of a home', exemption_first_help: 'they did not own their main home in the last four years, and the price pays for it within two years. Fill in the part of the price used for this. Only once.',
      exemption_care: 'Moved to a nursing home', exemption_care_help: 'former main home, sold within two years without being let, with a limit of income (30,024 € for one tax share, for a sale in 2026).',
      exemption_modest: 'Pension or disability, low income', exemption_modest_help: 'reference income of the year before last under a limit (12,793 € for one tax share, for a sale in 2026), and no wealth tax.',
      exemption_other: 'Other', exemption_other_help: 'such as an expropriation, a sale to a social housing body or an owner who lives abroad, once checked with the notary.'
    },
    seasonal: {
      title: 'Tourist rentals', help: 'Only recorded income counts towards the totals. Dates include the last occupied night.',
      feeds: 'Platform connections', connect: 'Connect a calendar or import income', sync: 'Refresh now', failed: 'Sync failed. Last successful calendar retained.',
      feed_help: 'To sync dates, paste the private calendar link for your listing. To import income only, leave the link blank.',
      choose: 'Select a suggestion or enter another platform name.', link: 'Private calendar link', guide: 'View guide',
      export_airbnb: 'Open your listing’s calendar, then Availability → Connect calendars → Connect to another website. Copy the Airbnb link.',
      export_booking: 'In the extranet, open Rates & Availability → Calendar → Sync calendars. If available, copy the export link for the listing.',
      export_gites: 'In the owner area, open Planning → Synchronisation Plannings iCal. Select the property and generate the export link. Menus vary by region.',
      export_vrbo: 'In the owner dashboard, select your listing and open Calendar. Look for Import/Export or availability settings, then export the calendar and copy its link.',
      export_other: 'In your listing’s calendar, look for Export or Sync. Copy the HTTPS link labelled iCal or ICS.',
      csv_help: 'Income (optional) · Upload or paste the full CSV with its header. Use YYYY-MM-DD and exclude the departure day. It replaces the previous statement for this property and platform.',
      overlap: 'Overlapping dates. Check the original calendars and recorded income before entering the stay.',
      conflict: 'Overlap', reserved: 'Booking', blocked: 'Unavailable or unconfirmed',
      add: 'Add an income', add_help: 'One line by stay, or by statement of a platform, such as one for each month. The income counts for the year of its last day.',
      calendar: 'Calendar of the stays', finished: 'Ended in this period - nights: {nights}, received: {amount} €',
      list: 'Income of the year', empty: 'There is no income for this year.', noproperty: 'Add a dwelling to the properties first.',
      by_property: 'By property', by_source: 'By platform', source: 'Platform', source_help: 'Such as Airbnb, Booking, or direct.',
      nights: 'Nights', gross: 'Price of the nights', cleaning: 'Cleaning and services', commission: 'Commission', commission_help: 'Kept by the platform, without VAT when it is established abroad.',
      foreign: 'Platform established abroad', foreign_help: 'Such as Airbnb or Booking, when their invoice has no French VAT: you then have to declare and pay 20% on the commission, even if your rents are exempted.',
      vat: 'VAT of the stays', commissionvat: 'VAT of the commissions', services: 'Hotel services, with stays of 30 nights at most', services_help: 'At least three of them: breakfast, regular cleaning, linen, reception. The stays then have 10% of VAT, once the VAT is declared.',
      vat_commissions: 'You have to declare {amount} of VAT on the commissions of the foreign platforms. Choose how often you declare the VAT in the page of the activity.',
      vat_over: 'The rentals with hotel services brought {receipts} without tax, above {limit}: they have VAT from the first day of the next year, and at once above {higher}.',
      vat_exceeded: 'The rentals with hotel services are above the limits of the VAT exemption ({limit} last year, or {higher} this year): choose to declare the VAT of the whole activity.', touristtax: 'Tourist tax', touristtax_help: 'Only what you receive and pay to the city yourself. Leave it empty when the platform pays it.',
      net: 'Received', average: 'By night', occupancy: 'Occupancy', paydate: 'Date of payment on the account', expected: 'Still expected', taxdue: 'Tourist tax to pay',
      over: '{label}: the limit of {limit} nights by year for a main home is exceeded.', missing: '{label}: the registration number is missing. Many cities ask for it, and the platforms show it.',
      tourist: 'Rented to tourists', number: 'Registration number', number_help: '13 characters, given by the city or the national service.', classifieduntil: 'Classified until', classifieduntil_help: 'Only with a classification (stars). It changes the flat rate and the tourist tax.',
      mainhome: 'Main home of the owner', limit: 'Nights allowed by year', limit_help: '120, or less when the city decided it (90 at the lowest).'
    },
    wording_owner: {
      menu: { condodetails: 'Activity' },
      condo: { title: 'Rentals', notifications: 'Notifications of the rentals' },
      estate: { owner: 'Owner' },
      message: { global: 'Messages', sendcondo: 'Send a message to all the owners' },
      sci: {
        name: 'Name of the activity', company: 'Activity', manager: 'Name of the owner', address: 'Address of the owner', associates: 'Owners', associate: 'Owner', associate_add: 'Add an owner', move: 'Change the parts', moves: 'History of the parts', shares: 'Parts',
        associates_help: 'With the email address of an existing account, the owner can connect and see everything. Otherwise, only their name is needed.',
        move_help: 'Sale or donation of a part. Leave the seller empty for new parts.', property_help: 'Leave it empty for the expenses of the whole activity.',
        lease_help: 'The rents are called every month. The tourist rentals have their own page.',
        income: { adjust_help: 'What Syncoop cannot calculate. The provisions of the condominium are deducted when they are paid; their line 230 corrects them the next year, with the statement of the property manager.' },
        link_help: 'Its fundraising calls then become draft expenses of the activity.',
        deadlines: { return_2044: 'Income tax return of the owners, unfurnished rentals (2044 or 2042), year {label}' },
        vat: { help: 'For the tourist rentals with hotel services, professional premises with the option, or the commissions of foreign platforms. The other rents have no VAT.' },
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
    season_nights: 'Nights close to the yearly limit, or above: {label} ({count})', season_number: 'Add the registration number of the tourist rental: {label}', season_tax: 'Pay the tourist tax of {label}',
    season_vat: 'Tourist rentals above the limit of the VAT exemption ({label})', season_commissions: 'Declare the VAT on the commissions of the foreign platforms'
  },
  error: {
    codes: {
      lease_kind: 'This kind of lease is not possible for this property.',
      lease_duration: 'The length is not possible: nine months at most for a student, and from one to ten months for a mobility lease.', lease_mobility: 'The rent of a mobility lease is not revised.',
      charges_flat: 'The charges of a mobility lease have a fixed amount. For an unfurnished dwelling, it is only possible with several tenants.', settlement_flat: 'The charges with a fixed amount are not settled.',
      season_property: 'Only a dwelling is rented to tourists.', season_dates: 'There are more nights than days, or the period is not over.', season_amounts: 'The price is missing, or the commission is higher than it.',
      season_feed: 'Check the HTTPS calendar URL or CSV format.',
      season_changed: 'Check the booking, its dates and any overlaps before recording the income.',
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
      commercial: 'Commercial', commercial_help: 'Pour un commerce, un artisan ou une industrie, neuf ans au moins. Un bureau peut aussi le choisir.',
      professional: 'Professionnel', professional_help: 'Pour une profession libérale, comme un médecin, un avocat ou un architecte : six ans au moins.',
      shortterm: 'Dérogatoire (commercial de courte durée)', shortterm_help: 'Un commerce pour trois ans au plus au total, sans droit au renouvellement (article L. 145-5 du code de commerce).',
      parking: 'Parking ou garage', parking_help: 'Durée et préavis libres. Pas pour un emplacement loué au locataire d\'un logement du même bailleur : il suit le bail du logement.',
      other: 'Autre', other_help: 'Résidence secondaire, logement de société, stockage, terrain... Ses règles sont celles du contrat. Ni pour la résidence principale du locataire, ni pour une terre louée à un agriculteur : choisissez le bail rural.',
      rural: 'Bail rural', rural_help: 'Terres ou bâtiments loués à un agriculteur, pour neuf ans au moins. Syncoop suit les loyers et l\'indice, mais ne rédige pas le contrat.',
      is_furnished: 'Loué avec des meubles', is_furnished_help: 'Aussi pour un parking loué avec un logement meublé : leurs revenus se déclarent ensemble.',
      deposit_empty: 'Au plus un mois de loyer hors charges.', deposit_furnished: 'Au plus deux mois de loyer hors charges.', deposit_student: 'Au plus deux mois de loyer hors charges.', deposit_commercial: 'Au plus trois mois de loyer pour un commerce ou un artisan (loi du 26 mai 2026).',
      flatcharges: 'Charges au forfait', flatcharges_help: 'Jamais régularisées. Seulement pour un meublé, une colocation ou un contrat libre.', flat: 'Charges (forfait)'
    },
    category: {
      seasonal_payout: 'Versement des locations saisonnières', seasonal_refund: 'Remboursement de locations saisonnières', owner_in: 'Apport personnel', owner_out: 'Prélèvement du propriétaire', fees: 'Honoraires comptables et juridiques',
      platform_fees: 'Commission d\'une plateforme', services: 'Ménage, linge, accueil', furniture: 'Achat de mobilier', tourist_tax: 'Taxe de séjour reversée à la commune', social_contributions: 'Cotisations sociales du propriétaire (URSSAF)'
    },
    assets: { component_furniture: 'Mobilier' },
    letters: {
      field_years_help: 'Vide : six ans pour une société, trois ans pour une SCI entre parents jusqu\'au quatrième degré ou pour une personne. Meublé : un an.',
      field_reason: 'Motif du bail mobilité',
      reason_training: 'Formation professionnelle', reason_studies: 'Études supérieures', reason_apprentice: 'Contrat d\'apprentissage', reason_internship: 'Stage', reason_volunteer: 'Service civique', reason_transfer: 'Mutation professionnelle', reason_mission: 'Mission temporaire'
    },
    inspections: { furniture: 'Inventaire du mobilier' },
    deadlines: { return_2031: 'Déclarations 2031 et 2033, année {label}', return_2042: 'Déclaration de revenus des propriétaires, meublé (2042 C PRO), année {label}', cfe: 'Cotisation foncière des entreprises (CFE)' },
    accounts: {
      close_help_bic: 'Les amortissements sont enregistrés, et la part au-dessus de la limite est gardée pour les années suivantes. Les opérations de l\'exercice ne changeront plus. Faites vérifier les comptes avant.',
      close_help_micro: 'Au forfait, aucun amortissement n\'est enregistré. Les opérations de l\'exercice ne changeront plus, et le suivant commence avec les soldes.'
    },
    owner: {
      short: 'Location en nom propre',
      new: { title: 'Nouvelle location en nom propre', description: 'Gérer les baux, les comptes et les résultats fiscaux de locations meublées (LMNP ou LMP) et vides, sans société.' },
      help: 'Pour des locations meublées et vides, seul ou en indivision. Leur fiscalité est différente : les dépenses sont réparties selon la façon dont chaque bien est loué.',
      name: 'Nom de l\'activité', manager: 'Nom du propriétaire', manager_help: 'Tel qu\'écrit dans les baux et les quittances, avec tous les propriétaires en cas d\'indivision.',
      owners: 'Propriétaires', owners_help: 'Avec leur part du bien, par exemple 50 et 50. Avec l\'adresse e-mail d\'un compte existant, un propriétaire peut se connecter et tout consulter. Sinon, seul son nom est nécessaire.',
      address: 'Adresse du propriétaire',
      siren_help: 'Facultatif. Les locations meublées doivent être immatriculées, ce qui donne ce numéro, demandé par leur déclaration. Les locations vides n\'en ont pas besoin.',
      real: 'Régime réel : charges et amortissements', micro: 'Forfait (micro-BIC)', micro_help: 'Pour les locations meublées. Le forfait déduit une part des recettes, sans aucune dépense. Le choix peut changer d\'une année à l\'autre, jusqu\'à la clôture de l\'exercice.',
      professional: 'Loueur professionnel (LMP)', professional_help: 'Quand le foyer reçoit plus de 23 000 € par an, et plus que ses autres revenus d\'activité. Les déficits réduisent alors le revenu global.',
      previousproperty: 'Déficits fonciers des années précédentes', previousproperty_help: 'Encore à utiliser sur les revenus fonciers, avant le premier exercice dans Syncoop.',
      previouslosses: 'Déficits des années précédentes', previousdeferred: 'Amortissements reportés des années précédentes', previous_help: 'Avant le premier exercice dans Syncoop, comme dans la dernière déclaration.'
    },
    furnished: {
      title: 'Locations meublées', nofurnished: 'Il n\'y a pas de location meublée pour cette année.', used: 'Régime choisi', noyear: 'Il n\'y a pas d\'exercice comptable pour cette année.',
      micro_title: 'Forfait (micro-BIC)', real_title: 'Régime réel',
      long: 'Loyers', classified: 'Meublés de tourisme classés', tourism: 'Meublés de tourisme non classés', allowance: 'Abattement forfaitaire',
      rents: 'Loyers et charges facturés', charges: 'Charges des biens', others: 'Autres produits et charges', depreciation: 'Amortissements de l\'année', previousdeferred: 'Amortissements reportés des années précédentes',
      limit: 'Limite des amortissements', deducted: 'Amortissements déduits', deferred: 'Amortissements à reporter', profit: 'Résultat avant les déficits antérieurs', usedlosses: 'Déficits antérieurs utilisés', taxable: 'Résultat imposable',
      deficits: 'Déficits à utiliser sur les prochaines locations meublées, pendant dix ans : {list}',
      notice: 'Préparé à partir des opérations confirmées, pour remplir les déclarations : Syncoop ne les envoie pas. La vente d\'un bien se déclare à part, par le notaire.',
      split: 'Seules les locations meublées sont comptées ici. Ce qui concerne les biens loués vides est dans les revenus fonciers.',
      reform: 'La loi de finances pour 2027 peut limiter les amortissements des locations meublées. Ce calcul suit encore les règles de 2026 : vérifiez-le avec un expert-comptable.',
      social: 'Prélèvements et cotisations', levies: 'Prélèvements sociaux ({rate}, estimation)', contributions: 'Cotisations enregistrées dans les opérations',
      social_none: 'Jusqu\'à {limit} de recettes, il n\'y a que les prélèvements sociaux, payés avec l\'impôt sur le revenu.',
      social_compare: 'Les recettes dépassent {limit}. Si elles dépassent aussi les autres revenus d\'activité du foyer, des cotisations remplacent les prélèvements sociaux : renseignez-vous auprès de l\'URSSAF, et enregistrez ses appels dans les opérations.',
      social_due: 'Des cotisations sont dues, à la place des prélèvements sociaux : le propriétaire est professionnel, ou les locations saisonnières dépassent {limit}. L\'URSSAF les calcule : enregistrez ses appels dans les opérations.',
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
    unfurnished: {
      title: 'Locations vides (formulaire 2044)', none: 'Il n\'y a pas de location vide pour cette année.', owner: 'Fiscalité de {name}',
      micro: 'Forfait (micro-foncier)', real: 'Régime réel',
      gross: 'Recettes brutes', allowance: 'Abattement forfaitaire de 30 %', expenses: 'Charges', interests: 'Intérêts et assurance d\'emprunt', profit: 'Revenu ou déficit de l\'année', useddeficits: 'Déficits antérieurs utilisés',
      global: 'Déficit imputé sur le revenu global', taxable: 'Revenu imposable', social: 'Prélèvements sociaux ({rate}, estimation)',
      deficits: 'Déficits à utiliser sur les prochains revenus fonciers, pendant dix ans : {list}',
      notice: 'Préparé à partir des opérations confirmées, pour remplir les déclarations : Syncoop ne les envoie pas. Vérifiez les numéros des lignes sur le formulaire de l\'année. Les plafonds sont ceux de tout le foyer : ajoutez les autres revenus fonciers. Un déficit imputé sur le revenu global est repris si le bien n\'est pas loué jusqu\'à la fin de la troisième année qui suit.',
      regime: 'Régime fiscal de l\'année', regime_auto: 'Forfait sous le plafond', regime_micro: 'Forfait', regime_real: 'Régime réel',
      regime_help: 'Sous {limit} de revenus par an, le forfait s\'applique de lui-même. Le régime réel est un choix pour trois ans.',
      refused: 'Un propriétaire dépasse {limit} : le forfait n\'est pas possible pour lui.',
      energyworks: 'Travaux de rénovation énergétique', energyworks_help: 'Part des travaux qui fait passer une classe énergie E, F ou G à D au moins, payée jusqu\'à fin 2027. Elle augmente le plafond du déficit imputé sur le revenu global, jusqu\'à 21 400 €.',
      unassigned: 'Des dépenses n\'ont pas de bien : elles sont réparties entre les locations meublées et vides selon les recettes. Indiquez leur bien pour être plus précis.',
      forms: 'Seules les locations meublées sont comprises.'
    },
    gains: {
      title: 'Plus-values', estimate: 'Estimation', simulate: 'Simuler une vente', empty: 'Ajoutez d\'abord un bien.',
      help: 'Estimation de l\'impôt sur la vente de chaque bien. Le notaire calcule l\'impôt réel, le déclare et le paie avec le prix. Les exonérations courantes, comme la résidence principale, se choisissent pour chaque propriétaire : leurs conditions sont à vérifier avec le notaire.',
      simulate_help: 'Ce qui reste vide vient des comptes.',
      professional: 'Un loueur professionnel (LMP) a d\'autres règles pour les plus-values, avec leurs propres exonérations. Elles ne sont pas estimées ici : consultez un expert-comptable avant une vente.',
      missing: 'À compléter : {list}.', purchasedate: 'date d\'achat', proposal: 'Dans les comptes : {amount} €.',
      price: 'Prix de vente', price_help: 'Sans le mobilier.', saledate: 'Date de la vente', salecosts: 'Frais du vendeur', salecosts_help: 'Par exemple les diagnostics, et l\'agence si le vendeur la paie.',
      purchase: 'Prix d\'achat', purchasecosts: 'Frais d\'achat', purchasecosts_help: 'Notaire, droits d\'enregistrement. Le forfait de 7,5 % est utilisé quand il est meilleur.',
      works: 'Travaux', works_help: 'Faits par des entreprises, avec leurs factures, et pas déjà déduits des revenus. Le forfait de 15 % est utilisé quand il est meilleur, après cinq ans.',
      depreciation: 'Amortissements déjà déduits', depreciation_help: 'Réintégrés dans la plus-value depuis le 15 février 2025, sans ceux du mobilier.', flat: 'forfait',
      residence: 'Dans une résidence pour étudiants, personnes âgées ou de soins', residence_help: 'Les amortissements ne sont alors pas réintégrés. Les conditions sont à vérifier avec le notaire.',
      gain: 'Plus-value brute', taxable: 'Imposable à l\'impôt sur le revenu, après {years} ans (−{rate} %)', income: 'Impôt sur le revenu (19 %)', socialbase: 'Imposable aux prélèvements sociaux (−{rate} %)', social: 'Prélèvements sociaux (17,2 %)', surtax: 'Taxe sur les plus-values élevées', total: 'Total',
      exempt: 'Pas d\'impôt : le prix ne dépasse pas 15 000 € par propriétaire.', loss: 'Pas d\'impôt : il n\'y a pas de plus-value. Une moins-value ne se déduit de rien.',
      exempted: 'Part exonérée de la plus-value', exemptions: 'Exonérations', exemption: 'Exonération', exemption_person: 'Propriétaire ou associé', exemption_rate: 'Part (%), tout si vide',
      exemption_help: 'Une exonération ne vaut que pour la part de la personne qui y a droit, par exemple pour sa résidence principale, une première vente ou des revenus modestes.',
      exemption_home: 'Résidence principale', exemption_home_help: 'la personne y habite le jour de la vente, ou l\'a quittée depuis moins d\'un an environ sans la louer. Un associé y habite gratuitement. Si la résidence principale n\'est qu\'une partie du bien, indiquez cette part.',
      exemption_first: 'Première vente d\'un logement', exemption_first_help: 'la personne n\'était pas propriétaire de sa résidence principale depuis quatre ans, et le prix sert à l\'acheter dans les deux ans. Indiquez la part du prix utilisée pour cela. Une seule fois.',
      exemption_care: 'Entrée en maison de retraite', exemption_care_help: 'ancienne résidence principale, vendue dans les deux ans sans avoir été louée, sous une limite de revenus (30 024 € pour une part fiscale, pour une vente en 2026).',
      exemption_modest: 'Retraite ou invalidité, revenus modestes', exemption_modest_help: 'revenu fiscal de référence de l\'avant-dernière année sous une limite (12 793 € pour une part fiscale, pour une vente en 2026), et pas d\'impôt sur la fortune immobilière.',
      exemption_other: 'Autre', exemption_other_help: 'par exemple une expropriation, une vente à un organisme de logement social ou un propriétaire qui vit à l\'étranger, une fois vérifiée avec le notaire.'
    },
    seasonal: {
      title: 'Locations saisonnières', help: 'Seuls les revenus enregistrés alimentent les totaux. Les dates incluent la dernière nuit occupée.',
      feeds: 'Connexions aux plateformes', connect: 'Connecter un calendrier ou importer des revenus', sync: 'Actualiser maintenant', failed: 'Échec de la synchronisation. Dernier calendrier conservé.',
      feed_help: 'Pour synchroniser les dates, collez le lien privé du calendrier de votre annonce. Si vous importez uniquement des revenus, laissez ce champ vide.',
      choose: 'Choisissez une suggestion ou saisissez le nom d’une autre plateforme.', link: 'Lien privé du calendrier', guide: 'Voir le guide',
      export_airbnb: 'Dans le calendrier de l’annonce, ouvrez Disponibilités → Associer des calendriers → Me connecter à un autre site web. Copiez le lien Airbnb.',
      export_booking: 'Dans l’extranet, ouvrez Tarifs et disponibilités → Calendrier → Synchroniser les calendriers. Si l’option est disponible, copiez le lien d’export de l’hébergement.',
      export_gites: 'Dans votre espace propriétaire, ouvrez Planning → Synchronisation Plannings iCal. Choisissez le gîte et générez le lien d’export. Les menus varient selon le relais.',
      export_vrbo: 'Dans votre espace propriétaire, ouvrez le calendrier de l’annonce. Cherchez Importer/exporter ou les paramètres de disponibilité, puis exportez le calendrier et copiez le lien.',
      export_other: 'Dans le calendrier de l’annonce, cherchez Exporter ou Synchroniser. Copiez le lien HTTPS indiqué sous iCal ou ICS.',
      csv_help: 'Revenus (facultatif) · Chargez ou collez le relevé CSV complet avec son en-tête. Dates au format AAAA-MM-JJ, jour de départ exclu. Il remplace le relevé précédent pour ce logement et cette plateforme.',
      overlap: 'Des dates se chevauchent. Vérifiez les calendriers d’origine et les revenus enregistrés avant de saisir le séjour.',
      conflict: 'Chevauchement', reserved: 'Réservation', blocked: 'Indisponibilité ou séjour à confirmer',
      add: 'Ajouter un revenu', add_help: 'Une ligne par séjour, ou par relevé de plateforme, par exemple un par mois. Le revenu compte pour l\'année de son dernier jour.',
      calendar: 'Calendrier des séjours', finished: 'Terminés sur la période - nuits : {nights}, reçu : {amount} €',
      list: 'Revenus de l\'année', empty: 'Il n\'y a pas de revenu pour cette année.', noproperty: 'Ajoutez d\'abord un logement dans les biens.',
      by_property: 'Par bien', by_source: 'Par plateforme', source: 'Plateforme', source_help: 'Par exemple Airbnb, Booking ou en direct.',
      nights: 'Nuits', gross: 'Prix des nuits', cleaning: 'Ménage et services', commission: 'Commission', commission_help: 'Gardée par la plateforme, hors TVA si elle est établie à l\'étranger.',
      foreign: 'Plateforme établie à l\'étranger', foreign_help: 'Par exemple Airbnb ou Booking, quand leur facture n\'a pas de TVA française : vous devez alors déclarer et payer 20 % sur la commission, même si vos loyers sont exonérés.',
      vat: 'TVA des séjours', commissionvat: 'TVA des commissions', services: 'Services hôteliers, avec des séjours de 30 nuits au plus', services_help: 'Au moins trois d\'entre eux : petit-déjeuner, ménage régulier, linge, accueil. Les séjours ont alors 10 % de TVA, dès que la TVA est déclarée.',
      vat_commissions: 'Vous devez déclarer {amount} de TVA sur les commissions des plateformes étrangères. Choisissez la fréquence des déclarations de TVA dans la page de l\'activité.',
      vat_over: 'Les locations avec services hôteliers ont rapporté {receipts} hors taxe, plus que {limit} : elles sont soumises à la TVA dès le premier jour de l\'année suivante, et tout de suite au-delà de {higher}.',
      vat_exceeded: 'Les locations avec services hôteliers dépassent les seuils de la franchise de TVA ({limit} l\'année précédente, ou {higher} cette année) : choisissez de déclarer la TVA de toute l\'activité.', touristtax: 'Taxe de séjour', touristtax_help: 'Seulement ce que vous recevez et reversez vous-même à la commune. Laissez vide si la plateforme la reverse.',
      net: 'Reçu', average: 'Par nuit', occupancy: 'Occupation', paydate: 'Date du versement sur le compte', expected: 'Encore attendu', taxdue: 'Taxe de séjour à reverser',
      over: '{label} : la limite de {limit} nuits par an pour une résidence principale est dépassée.', missing: '{label} : il manque le numéro d\'enregistrement. De nombreuses communes le demandent, et les plateformes l\'affichent.',
      tourist: 'Loué à des touristes', number: 'Numéro d\'enregistrement', number_help: '13 caractères, donnés par la commune ou le service national.', classifieduntil: 'Classé jusqu\'au', classifieduntil_help: 'Seulement avec un classement (étoiles). Il change le forfait et la taxe de séjour.',
      mainhome: 'Résidence principale du propriétaire', limit: 'Nuits autorisées par an', limit_help: '120, ou moins si la commune l\'a décidé (90 au plus bas).'
    },
    wording_owner: {
      menu: { condodetails: 'Activité' },
      condo: { title: 'Locations', notifications: 'Notifications des locations' },
      estate: { owner: 'Propriétaire' },
      message: { global: 'Messages', sendcondo: 'Envoyer un message à tous les propriétaires' },
      sci: {
        name: 'Nom de l\'activité', company: 'Activité', manager: 'Nom du propriétaire', address: 'Adresse du propriétaire', associates: 'Propriétaires', associate: 'Propriétaire', associate_add: 'Ajouter un propriétaire', move: 'Modifier les parts', moves: 'Historique des parts', shares: 'Parts',
        associates_help: 'Avec l\'adresse e-mail d\'un compte existant, le propriétaire peut se connecter et tout consulter. Sinon, seul son nom est nécessaire.',
        move_help: 'Vente ou donation d\'une part. Laissez le cédant vide pour de nouvelles parts.', property_help: 'À laisser vide pour les dépenses de toute l\'activité.',
        lease_help: 'Les loyers sont appelés chaque mois. Les locations saisonnières ont leur propre page.',
        income: { adjust_help: 'Ce que Syncoop ne peut pas calculer. Les provisions de copropriété sont déduites lors de leur paiement ; la ligne 230 les corrige l\'année suivante, avec le décompte du syndic.' },
        link_help: 'Ses appels de fonds deviennent alors des dépenses à confirmer de l\'activité.',
        deadlines: { return_2044: 'Déclaration de revenus des propriétaires, locations vides (2044 ou 2042), année {label}' },
        vat: { help: 'Pour les locations saisonnières avec services hôteliers, les locaux professionnels avec option, ou les commissions de plateformes étrangères. Les autres loyers n\'ont pas de TVA.' },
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
    season_nights: 'Nuits proches de la limite annuelle, ou au-delà : {label} ({count})', season_number: 'Ajouter le numéro d\'enregistrement du meublé de tourisme : {label}', season_tax: 'Reverser la taxe de séjour de {label}',
    season_vat: 'Locations saisonnières au-dessus du seuil de la franchise de TVA ({label})', season_commissions: 'Déclarer la TVA sur les commissions des plateformes étrangères'
  },
  error: {
    codes: {
      lease_kind: 'Ce type de bail n\'est pas possible pour ce bien.',
      lease_duration: 'La durée n\'est pas possible : neuf mois au plus pour un étudiant, et d\'un à dix mois pour un bail mobilité.', lease_mobility: 'Le loyer d\'un bail mobilité n\'est pas révisé.',
      charges_flat: 'Les charges d\'un bail mobilité sont au forfait. Pour un logement vide, c\'est seulement possible avec plusieurs locataires.', settlement_flat: 'Les charges au forfait ne sont pas régularisées.',
      season_property: 'Seul un logement se loue à des touristes.', season_dates: 'Il y a plus de nuits que de jours, ou la période n\'est pas terminée.', season_amounts: 'Il manque le prix, ou la commission est plus élevée que lui.',
      season_feed: 'Vérifiez le lien HTTPS du calendrier ou le format du relevé CSV.',
      season_changed: 'Vérifiez la réservation, ses dates et les chevauchements avant de saisir le revenu.',
      season_used: 'Le versement de ce revenu est déjà confirmé : retirez-le d\'abord des opérations.'
    }
  }
}

export default { en, fr }

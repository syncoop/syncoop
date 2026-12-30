/** Texts about the VAT, the tax forms, the documents of the leases, the deadlines and the profitability of an SCI. */
const en = {
  sci: {
    category: { vat_payment: 'Payment of the VAT', vat_refund: 'Refund of the VAT' },
    business: 'Tenant company',
    business_help: 'For a professional tenant. The people above represent it.',
    business_siren: 'SIREN number of the tenant',
    business_siren_help: 'Required on the invoices to a company.',
    document: 'Attached document',
    document_add: 'Add an invoice',
    emails: {
      notices: 'Send the rent notices by email',
      notices_help: 'As soon as the rent is called, before its payment date.',
      receipts: 'Send the receipts by email',
      receipts_help: 'Once the rent is entirely paid. The tenant must have agreed to receive them by email.'
    },
    vat: {
      title: 'VAT',
      none: 'Not declared',
      month: 'Declared every month',
      quarter: 'Declared every quarter',
      help: 'Only if the company opted for the VAT, on the rents of premises used by professionals. The rents of dwellings are exempted.',
      rate: 'VAT rate',
      rate_help: 'Added to the rent and to the charges, which are then without tax.',
      included: 'Of which VAT',
      included_help: 'The part which can be recovered, or which was collected.',
      done: 'Declared',
      record: 'The return is sent',
      record_help: 'The VAT of the period is closed in the books, and the payment is added to the operations to confirm.',
      undo: 'Undo the return',
      undo_help: 'The entry is canceled. It is only possible for the last one, before its payment.',
      notice: 'Amounts for the form 3310-CA3, from what was received and paid. Check the numbers of the lines on the form of the year.',
      late: 'Operations of periods already declared were added, changed or removed. This return includes the difference: {collected} of VAT collected and {deductible} of deductible VAT. If more than €4,000 of VAT collected was left out, ask your accountant whether a corrected return of the period is needed.',
      scope: 'What is declared', scope_all: 'The whole activity', scope_commissions: 'Only the commissions of foreign platforms', scope_help: 'The commissions alone are for a rental activity without VAT: nothing is then deducted.',
      line_A1: 'Sales, services',
      line_A3: 'Services bought from a supplier established abroad',
      line_08: 'Rate of 20%, base',
      line_08t: 'Rate of 20%, tax',
      line_09: 'Rate of 5.5%, base',
      line_09t: 'Rate of 5.5%, tax',
      line_9B: 'Rate of 10%, base',
      line_9Bt: 'Rate of 10%, tax',
      line_15: 'VAT deducted before, to give back',
      line_16: 'Total of the VAT collected',
      line_19: 'Deductible VAT on fixed assets',
      line_20: 'Deductible VAT on other goods and services',
      line_21: 'Other VAT to deduct, left out of the previous returns',
      line_22: 'Credit of the previous return',
      line_23: 'Total of the deductible VAT',
      line_27: 'Credit to carry forward',
      line_28: 'VAT to pay'
    },
    forms: {
      title: 'Tax forms',
      help: 'Help to fill in the forms 2065 and 2033, in whole euros. Check the numbers of the boxes on the forms of the year. They must be sent electronically, from the professional account of the tax website or by an accountant.',
      a_028: 'Tangible assets, gross', a_030: 'Tangible assets, depreciation', a_044: 'Total of the fixed assets, gross', a_048: 'Total of the fixed assets, depreciation', a_068: 'Tenants', a_072: 'Other receivables', a_084: 'Bank',
      a_096: 'Total of the current assets', a_110: 'Total, gross', a_112: 'Total, depreciation', a_120: 'Capital', a_132: 'Reserves', a_134: 'Retained earnings', a_136: 'Result of the year', a_142: 'Total of the equity', a_156: 'Loans',
      a_166: 'Suppliers', a_169: 'VAT included in box 172', a_172: 'Tax and social security liabilities', a_173: 'Shareholders’ current accounts', a_175: 'Other debts', a_176: 'Total of the debts', a_180: 'Total of the liabilities',
      pendingResult: 'Provisional balance sheet. The following prior result is included in equity pending allocation.',
      pendingEquity: 'Prior result pending allocation',
      beforeLosses: 'Tax result before loss relief',
      usedLosses: 'Prior losses deducted',
      taxBase: 'Taxable profit after loss relief',
      normalBase: 'Profit taxed at the standard rate',
      reducedBase: 'Profit taxed at 15%',
      missingBase: 'The tax breakdown for this closing could not be verified. Check the original return.',
      b_218: 'Services', b_230: 'Other income', b_232: 'Total of the operating income', b_242: 'Other external expenses', b_244: 'Taxes', b_252: 'Social contributions', b_254: 'Depreciation of the year', b_262: 'Other expenses', b_264: 'Total of the operating expenses',
      b_352: 'Profit before loss relief', b_354: 'Loss before loss relief', b_360: 'Prior losses deducted', b_370: 'Profit after loss relief', b_372: 'Loss after loss relief',
      b_270: 'Operating result', b_294: 'Financial expenses', b_306: 'Corporate tax', b_310: 'Profit or loss'
    },
    profitability: {
      title: 'Profitability',
      help: 'What was received and paid during the year, without VAT nor taxes on the income. The yields are compared with the purchase, its fees and the works, over a full year.',
      rents: 'Rents and charges received', expenses: 'Expenses', net: 'Net income', interests: 'Interests and insurance of the loans', cash: 'Left after the loans', invested: 'Invested', grossyield: 'Gross yield', netyield: 'Net yield', occupancy: 'Occupancy'
    },
    deadlines: {
      title: 'Deadlines',
      help: 'Usual dates, for the next twelve months. The administration can move them every year: check them on its website.',
      property_tax: 'Property tax', occupation: 'Declare the changes of occupants to the tax administration', return_2072: 'Return 2072 of the company, year {label}', return_2044: 'Income tax return of the associates (2044), year {label}',
      return_2065: 'Returns 2065 and 2033, year {label}', tax_balance: 'Balance of the corporate tax, year {label}', tax_instalment: 'Corporate tax instalment', assembly: 'Assembly on the accounts of {label}', vat_return: 'VAT return of {label}',
      lease_end: 'End of the lease of {label}', insurance: 'Insurance certificate of {label}', rural_notice: 'Last day to refuse the renewal of the rural lease of {label}'
    },
    opening: {
      title: 'Opening balances',
      help: 'For a company which existed before its first year here: its situation on {date}, from its last balance sheet. The result of the previous years is deduced. The rents which were not paid before this date are not included.',
      remove: 'The opening balances are already recorded. Remove them to write them again?',
      bank: 'Bank',
      properties: 'Purchase price of the properties',
      loans: 'Remaining capital of the loans',
      deposits: 'Deposits received',
      capital: 'Capital paid by each associate',
      currents: 'Current accounts of the associates (negative when they owe money)'
    },
    letters: {
      title: 'Documents',
      help: 'The documents are written in French, for the French law. The contracts are models: have them read by a lawyer before their first use, and print them to be signed.',
      sent: 'Sent on {date}',
      send: 'Send by email',
      send_help: 'Send "{name}" to the tenants? A simple email is not a registered letter.',
      lease: 'Rental contract', lease_help: 'The parties, the rent, the index and the deposit come from the lease. Fill in the rest.',
      notice: 'Rent notice', invoice: 'Invoice', revision: 'Letter of revision', settlement: 'Statement of charges', correction: 'Credit note',
      formalnotice: 'Formal notice', formalnotice_help: 'To send by registered letter. The amounts come from the late rents.',
      insurance: 'Request for the insurance certificate',
      guarantee: 'Guarantee', guarantee_help: 'The guarantor writes the mention about the amount by hand, and receives a copy of the lease.',
      inspection: 'Inspection',
      housing_single: 'Single house', housing_collective: 'Building with several dwellings', energy_private: 'Individual', energy_collective: 'Collective',
      field_years: 'Duration in years',
      lease_create: 'Create the contract', lease_missing: 'No contract on file. Upload an existing PDF or create one with Syncoop.',
      uploadLease: 'Upload a lease', uploadHelp: 'The original PDF is archived for managers. Syncoop checks the first 25 pages for text locally. No lease data changes without your confirmation.',
      reviewImport: 'Review imported lease', archived: 'PDF archived. Importing it did not change your lease.',
      checkImport: 'Compare the figures with the original. Review and save each change separately. The start date is shown for comparison only.',
      emptyImport: 'No usable fields detected. Scanned pages without text are archived without transcription.',
      recorded: 'On file', reviewLease: 'Review lease details', reviewTerms: 'Review rent and charges',
      field_years_commercial: 'At least nine years.', field_years_professional: 'At least six years.',
      field_trade: 'Shop, craft or industry (not only offices or storage)', field_trade_help: 'The deposit is then limited to three months of rent, and given back within three months.',
      field_use: 'Use of the property', field_use_help: 'For example: second home, housing of an employee, storage.', field_months: 'Duration in months', field_months_help: 'Then renewed for the same time.', field_notice: 'Notice, in months',
      field_taxid: 'Tax identifier of the dwelling', field_taxid_help: 'In the professional account of the tax website, with the properties.',
      field_housing: 'Type of housing', field_built: 'Period of construction', field_rooms: 'Number of main rooms', field_heating: 'Heating', field_water: 'Hot water',
      field_energycost: 'Estimated yearly cost of the energy', field_energycost_help: 'As written in the energy diagnosis, with the year of its prices.',
      field_previousrent: 'Rent of the previous tenant', field_previousrent_help: 'If they left less than 18 months ago: amount, date of payment and of the last revision.',
      field_reference: 'Rent control', field_reference_help: 'Where the rents are controlled: reference rent, maximal rent, and supplement if any.',
      field_servitude: 'The city only allows main homes here (article L. 151-14-1)',
      field_activity: 'Activity allowed in the premises', field_sharing: 'Charges and taxes paid by the tenant', field_sharing_help: 'A precise list is mandatory.',
      field_description: 'Description', field_equipment: 'Equipment', field_annexes: 'Cellar, parking space, garden...', field_works: 'Works since the last lease', field_phones: 'Phone numbers (optional)', field_agent: 'Agent of the landlord',
      field_clauses: 'Special conditions', field_place: 'Signed in', field_guarantor: 'First name and last name of the guarantor', field_birth: 'Born on, in', field_guarantoraddress: 'Address of the guarantor', field_limit: 'Maximal amount',
      field_until: 'Until', field_until_help: 'Empty: without limit, the guarantor can then end it for the end of the current lease.', field_days: 'Days to pay'
    },
    inspections: {
      title: 'Inspections', type_in: 'Entry inspection', type_out: 'Exit inspection', add_in: 'Entry inspection', add_out: 'Exit inspection', generate: 'Create the document', address: 'New address of the tenant',
      meters: 'Meters', value: 'Value', keys: 'Keys', count: 'Number', room: 'Room', room_add: 'Add a room', state: 'State', comment: 'Comment',
      state_new: 'New', state_good: 'Good', state_used: 'Used', state_bad: 'Bad', state_missing: 'Missing'
    }
  },
  task: {
    sci_return_2065: 'Send the tax returns 2065 and 2033 ({label})', sci_tax_balance: 'Pay the balance of the corporate tax ({label})', sci_tax_instalment: 'Pay the corporate tax instalment', sci_vat_return: 'Declare the VAT of {label}',
    sci_occupation: 'Declare the changes of occupants to the tax administration'
  },
  error: {
    codes: {
      vat_dwelling: 'The rent of a dwelling has no VAT.', vat_company: 'The company does not declare the VAT, or this category has none.', vat_period: 'The period is not over, or it is already declared.', vat_order: 'Declare the VAT of the previous periods first: it could not be declared afterwards.', vat_used: 'The VAT is already paid, or the next period is already declared.',
      letter_call: 'There is no call for this document.', letter_revision: 'The rent was not revised yet.', inspection_used: 'The document of this inspection already exists: remove it first.'
    }
  }
}

const fr = {
  sci: {
    category: { vat_payment: 'Paiement de la TVA', vat_refund: 'Remboursement de TVA' },
    business: 'Société locataire',
    business_help: 'Pour un locataire professionnel. Les personnes ci-dessus la représentent.',
    business_siren: 'Numéro SIREN du locataire',
    business_siren_help: 'Obligatoire sur les factures à une entreprise.',
    document: 'Document joint',
    document_add: 'Ajouter une facture',
    emails: {
      notices: 'Envoyer les avis d\'échéance par e-mail',
      notices_help: 'Dès que le loyer est appelé, avant sa date de paiement.',
      receipts: 'Envoyer les quittances par e-mail',
      receipts_help: 'Quand le loyer est entièrement payé. Le locataire doit avoir accepté de les recevoir par e-mail.'
    },
    vat: {
      title: 'TVA',
      none: 'Non déclarée',
      month: 'Déclarée chaque mois',
      quarter: 'Déclarée chaque trimestre',
      help: 'Seulement si la société a opté pour la TVA, sur les loyers de locaux à usage professionnel. Les loyers des logements en sont exonérés.',
      rate: 'Taux de TVA',
      rate_help: 'Ajoutée au loyer et aux charges, qui sont alors hors taxe.',
      included: 'Dont TVA',
      included_help: 'La part récupérable, ou collectée.',
      done: 'Déclarée',
      record: 'La déclaration est envoyée',
      record_help: 'La TVA de la période est soldée en comptabilité, et le paiement est ajouté aux opérations à confirmer.',
      undo: 'Annuler la déclaration',
      undo_help: 'L\'écriture est annulée. C\'est possible seulement pour la dernière, avant son paiement.',
      notice: 'Montants pour le formulaire 3310-CA3, d\'après ce qui a été encaissé et payé. Vérifiez les numéros des lignes sur le formulaire de l\'année.',
      late: 'Des opérations de périodes déjà déclarées ont été ajoutées, modifiées ou supprimées. Cette déclaration comprend la différence : {collected} de TVA collectée et {deductible} de TVA déductible. Si plus de 4 000 € de TVA collectée ont été oubliés, demandez à votre comptable si une déclaration rectificative de la période est nécessaire.',
      scope: 'Ce qui est déclaré', scope_all: 'Toute l\'activité', scope_commissions: 'Seulement les commissions de plateformes étrangères', scope_help: 'Les commissions seules sont pour une activité de location sans TVA : rien n\'est alors déduit.',
      line_A1: 'Ventes, prestations de services',
      line_A3: 'Achats de services à un fournisseur établi à l\'étranger',
      line_08: 'Taux de 20 %, base',
      line_08t: 'Taux de 20 %, taxe',
      line_09: 'Taux de 5,5 %, base',
      line_09t: 'Taux de 5,5 %, taxe',
      line_9B: 'Taux de 10 %, base',
      line_9Bt: 'Taux de 10 %, taxe',
      line_15: 'TVA antérieurement déduite à reverser',
      line_16: 'Total de la TVA brute',
      line_19: 'TVA déductible sur immobilisations',
      line_20: 'TVA déductible sur autres biens et services',
      line_21: 'Autre TVA à déduire, oubliée dans les déclarations précédentes',
      line_22: 'Report du crédit de la déclaration précédente',
      line_23: 'Total de la TVA déductible',
      line_27: 'Crédit à reporter',
      line_28: 'TVA à payer'
    },
    forms: {
      title: 'Liasse fiscale',
      help: 'Aide pour remplir les formulaires 2065 et 2033, en euros entiers. Vérifiez les numéros des cases sur les formulaires de l\'année. Ils s\'envoient par voie électronique, depuis l\'espace professionnel du site des impôts ou par un expert-comptable.',
      a_028: 'Immobilisations corporelles, brut', a_030: 'Immobilisations corporelles, amortissements', a_044: 'Total de l\'actif immobilisé, brut', a_048: 'Total de l\'actif immobilisé, amortissements', a_068: 'Clients (locataires)', a_072: 'Autres créances', a_084: 'Disponibilités',
      a_096: 'Total de l\'actif circulant', a_110: 'Total général, brut', a_112: 'Total général, amortissements', a_120: 'Capital', a_132: 'Réserves', a_134: 'Report à nouveau', a_136: 'Résultat de l\'exercice', a_142: 'Total des capitaux propres', a_156: 'Emprunts',
      a_166: 'Fournisseurs', a_169: 'Dont TVA comprise dans la case 172', a_172: 'Dettes fiscales et sociales', a_173: 'Comptes courants d’associés', a_175: 'Autres dettes', a_176: 'Total des dettes', a_180: 'Total du passif',
      pendingResult: 'Bilan provisoire. Les capitaux propres incluent un résultat antérieur en attente d’affectation de',
      pendingEquity: 'Résultat antérieur en attente d’affectation',
      beforeLosses: 'Résultat fiscal avant imputation des déficits',
      usedLosses: 'Déficits antérieurs imputés',
      taxBase: 'Bénéfice imposable après imputation',
      normalBase: 'Bénéfice imposable au taux normal',
      reducedBase: 'Bénéfice imposable à 15 %',
      missingBase: 'La ventilation fiscale de cette clôture n’a pas pu être vérifiée. Consultez la déclaration d’origine.',
      b_218: 'Prestations de services', b_230: 'Autres produits', b_232: 'Total des produits d\'exploitation', b_242: 'Autres charges externes', b_244: 'Impôts et taxes', b_252: 'Charges sociales', b_254: 'Dotations aux amortissements', b_262: 'Autres charges', b_264: 'Total des charges d\'exploitation',
      b_352: 'Bénéfice fiscal avant imputation', b_354: 'Déficit fiscal avant imputation', b_360: 'Déficits antérieurs imputés', b_370: 'Bénéfice fiscal après imputation', b_372: 'Déficit fiscal après imputation',
      b_270: 'Résultat d\'exploitation', b_294: 'Charges financières', b_306: 'Impôt sur les sociétés', b_310: 'Bénéfice ou perte'
    },
    profitability: {
      title: 'Rentabilité',
      help: 'Ce qui a été encaissé et payé pendant l\'année, sans la TVA ni l\'impôt sur les revenus. Les rendements sont rapportés à l\'achat, à ses frais et aux travaux, sur une année pleine.',
      rents: 'Loyers et charges encaissés', expenses: 'Dépenses', net: 'Revenu net', interests: 'Intérêts et assurance des emprunts', cash: 'Reste après les emprunts', invested: 'Investi', grossyield: 'Rendement brut', netyield: 'Rendement net', occupancy: 'Occupation'
    },
    deadlines: {
      title: 'Échéances',
      help: 'Dates habituelles, pour les douze prochains mois. L\'administration peut les déplacer chaque année : vérifiez-les sur son site.',
      property_tax: 'Taxe foncière', occupation: 'Déclarer les changements d\'occupants au service des impôts', return_2072: 'Déclaration 2072 de la société, année {label}', return_2044: 'Déclaration de revenus des associés (2044), année {label}',
      return_2065: 'Déclarations 2065 et 2033, exercice {label}', tax_balance: 'Solde de l\'impôt sur les sociétés, exercice {label}', tax_instalment: 'Acompte d\'impôt sur les sociétés', assembly: 'Assemblée sur les comptes de {label}', vat_return: 'Déclaration de TVA de {label}',
      lease_end: 'Fin du bail de {label}', insurance: 'Attestation d\'assurance de {label}', rural_notice: 'Dernier jour pour refuser le renouvellement du bail rural de {label}'
    },
    opening: {
      title: 'Soldes de reprise',
      help: 'Pour une société qui existait avant son premier exercice ici : sa situation au {date}, d\'après son dernier bilan. Le résultat des années précédentes en est déduit. Les loyers impayés avant cette date ne sont pas repris.',
      remove: 'Les soldes de reprise sont déjà enregistrés. Les supprimer pour les saisir à nouveau ?',
      bank: 'Banque',
      properties: 'Prix d\'achat des biens',
      loans: 'Capital restant dû des emprunts',
      deposits: 'Dépôts de garantie reçus',
      capital: 'Capital versé par chaque associé',
      currents: 'Comptes courants d\'associés (négatif s\'ils doivent de l\'argent)'
    },
    letters: {
      title: 'Documents',
      help: 'Les contrats sont des modèles : faites-les relire par un juriste avant leur première utilisation, et imprimez-les pour les signer.',
      sent: 'Envoyé le {date}',
      send: 'Envoyer par e-mail',
      send_help: 'Envoyer « {name} » aux locataires ? Un simple e-mail n\'est pas une lettre recommandée.',
      lease: 'Contrat de location', lease_help: 'Les parties, le loyer, l\'indice et le dépôt de garantie proviennent du bail. Complétez le reste.',
      notice: 'Avis d\'échéance', invoice: 'Facture', revision: 'Lettre de révision', settlement: 'Décompte des charges', correction: 'Avoir',
      formalnotice: 'Mise en demeure', formalnotice_help: 'À envoyer en lettre recommandée. Les montants proviennent des loyers en retard.',
      insurance: 'Demande d\'attestation d\'assurance',
      guarantee: 'Acte de cautionnement', guarantee_help: 'La caution écrit elle-même la mention sur le montant, et reçoit un exemplaire du bail.',
      inspection: 'État des lieux',
      housing_single: 'Maison individuelle', housing_collective: 'Immeuble collectif', energy_private: 'Individuel', energy_collective: 'Collectif',
      field_years: 'Durée en années',
      lease_create: 'Générer le bail', lease_missing: 'Aucun contrat archivé. Déposez un PDF existant ou générez le bail avec Syncoop.',
      uploadLease: 'Déposer un bail', uploadHelp: 'Le PDF original sera archivé pour les gestionnaires. Syncoop analyse localement le texte des 25 premières pages. Aucune donnée du bail ne change sans votre confirmation.',
      reviewImport: 'Vérifier le bail déposé', archived: 'PDF archivé. Le dépôt n’a pas modifié le bail.',
      checkImport: 'Vérifiez les données avec le PDF original. Chaque formulaire doit être validé séparément. La date de début est affichée uniquement pour comparaison.',
      emptyImport: 'Aucune donnée exploitable détectée. Les pages scannées sans texte sont archivées sans transcription.',
      recorded: 'Bail actuel', reviewLease: 'Vérifier les données du bail', reviewTerms: 'Vérifier le loyer et les charges',
      field_years_commercial: 'Au moins neuf ans.', field_years_professional: 'Au moins six ans.',
      field_trade: 'Commerce, artisanat ou industrie (pas seulement des bureaux ou un entrepôt)', field_trade_help: 'Le dépôt de garantie est alors limité à trois mois de loyer, et rendu dans les trois mois.',
      field_use: 'Usage du bien', field_use_help: 'Par exemple : résidence secondaire, logement d\'un salarié, stockage.', field_months: 'Durée en mois', field_months_help: 'Puis reconduit pour la même durée.', field_notice: 'Préavis, en mois',
      field_taxid: 'Identifiant fiscal du logement', field_taxid_help: 'Dans l\'espace professionnel du site des impôts, avec les biens immobiliers.',
      field_housing: 'Type d\'habitat', field_built: 'Période de construction', field_rooms: 'Nombre de pièces principales', field_heating: 'Chauffage', field_water: 'Eau chaude',
      field_energycost: 'Dépenses annuelles d\'énergie estimées', field_energycost_help: 'Comme indiqué dans le DPE, avec l\'année des prix utilisés.',
      field_previousrent: 'Loyer du précédent locataire', field_previousrent_help: 'S\'il est parti depuis moins de 18 mois : montant, date de versement et de dernière révision.',
      field_reference: 'Encadrement des loyers', field_reference_help: 'Là où les loyers sont encadrés : loyer de référence, loyer de référence majoré, et complément éventuel.',
      field_servitude: 'Servitude de résidence principale (article L. 151-14-1)',
      field_activity: 'Activité autorisée dans les locaux', field_sharing: 'Charges et impôts payés par le preneur', field_sharing_help: 'Un inventaire précis est obligatoire.',
      field_description: 'Description', field_equipment: 'Équipements', field_annexes: 'Cave, stationnement, jardin...', field_works: 'Travaux depuis le dernier bail', field_phones: 'Téléphones (facultatif)', field_agent: 'Mandataire du bailleur',
      field_clauses: 'Conditions particulières', field_place: 'Fait à', field_guarantor: 'Prénom et nom de la caution', field_birth: 'Né(e) le, à', field_guarantoraddress: 'Adresse de la caution', field_limit: 'Montant maximal',
      field_until: 'Jusqu\'au', field_until_help: 'Vide : durée indéterminée, la caution peut alors y mettre fin pour le terme du bail en cours.', field_days: 'Jours pour payer'
    },
    inspections: {
      title: 'États des lieux', type_in: 'État des lieux d\'entrée', type_out: 'État des lieux de sortie', add_in: 'État des lieux d\'entrée', add_out: 'État des lieux de sortie', generate: 'Créer le document', address: 'Nouvelle adresse du locataire',
      meters: 'Compteurs', value: 'Relevé', keys: 'Clés', count: 'Nombre', room: 'Pièce', room_add: 'Ajouter une pièce', state: 'État', comment: 'Commentaire',
      state_new: 'Neuf', state_good: 'Bon', state_used: 'Usagé', state_bad: 'Mauvais', state_missing: 'Absent'
    }
  },
  task: {
    sci_return_2065: 'Envoyer les déclarations 2065 et 2033 ({label})', sci_tax_balance: 'Payer le solde de l\'impôt sur les sociétés ({label})', sci_tax_instalment: 'Payer l\'acompte d\'impôt sur les sociétés', sci_vat_return: 'Déclarer la TVA de {label}',
    sci_occupation: 'Déclarer les changements d\'occupants au service des impôts'
  },
  error: {
    codes: {
      vat_dwelling: 'Le loyer d\'un logement n\'a pas de TVA.', vat_company: 'La société ne déclare pas la TVA, ou cette catégorie n\'en a pas.', vat_period: 'La période n\'est pas terminée, ou est déjà déclarée.', vat_order: 'Déclarez d\'abord la TVA des périodes précédentes : elle ne pourrait plus l\'être ensuite.', vat_used: 'La TVA est déjà payée, ou la période suivante est déjà déclarée.',
      letter_call: 'Il n\'y a pas d\'appel pour ce document.', letter_revision: 'Le loyer n\'a pas encore été révisé.', inspection_used: 'Le document de cet état des lieux existe déjà : supprimez-le d\'abord.'
    }
  }
}

export default { en, fr }

/** Default accounts of an SCI, from the general chart of accounts applied since 2025. */
export const SCI_NUMBERS = [
  ['101', 'Capital', 'advance'],
  ['1068', 'Autres réserves', 'advance'],
  ['110', 'Report à nouveau (solde créditeur)', 'advance'],
  ['119', 'Report à nouveau (solde débiteur)', 'advance'],
  ['120', 'Résultat de l\'exercice (bénéfice)', 'advance'],
  ['129', 'Résultat de l\'exercice (perte)', 'advance'],
  ['164', 'Emprunts auprès des établissements de crédit', 'advance'],
  ['165', 'Dépôts et cautionnements reçus', 'advance'],
  ['211', 'Terrains', 'asset'],
  ['213', 'Constructions', 'asset'],
  ['2813', 'Amortissements des constructions', 'asset'],
  ['401', 'Fournisseurs', 'thirdparty'],
  ['411', 'Locataires', 'thirdparty'],
  ['444', 'État - Impôts sur les bénéfices', 'thirdparty'],
  ['455', 'Associés - Comptes courants', 'thirdparty'],
  ['457', 'Associés - Dividendes à payer', 'thirdparty'],
  ['467', 'Autres comptes débiteurs ou créditeurs', 'thirdparty'],
  ['512', 'Banques', 'financial'],
  ['606', 'Eau, énergie et fournitures', 'expense'],
  ['614', 'Charges locatives et de copropriété', 'expense'],
  ['615', 'Entretien et réparations', 'expense'],
  ['616', 'Primes d\'assurance', 'expense'],
  ['622', 'Rémunérations d\'intermédiaires et honoraires', 'expense'],
  ['627', 'Services bancaires', 'expense'],
  ['635', 'Impôts et taxes', 'expense'],
  ['657', 'Valeurs comptables des immobilisations cédées', 'expense'],
  ['658', 'Charges diverses de gestion courante', 'expense'],
  ['661', 'Charges d\'intérêts', 'expense'],
  ['681', 'Dotations aux amortissements', 'expense'],
  ['695', 'Impôts sur les bénéfices', 'expense'],
  ['706', 'Loyers', 'income'],
  ['708', 'Charges refacturées aux locataires', 'income'],
  ['757', 'Produits des cessions d\'immobilisations', 'income'],
  ['758', 'Produits divers de gestion courante', 'income']
].map(([code, label, nclass]) => ({ code, label, nclass }));

/**
 * What can be recorded on the bank account.
 * - sign: 1 for the money received, -1 for the money paid
 * - code: other account
 * - needs: what it is about, with its own account for the tenants and the associates
 * - line: line of the form 2072-S (annex 1), nothing when it does not count for the income tax
 * - recoverable: can be included, at least partly, in the charges of the tenants
 */
export const CATEGORIES = {
  rent: { sign: 1, code: '411', needs: 'lease' },
  rent_refund: { sign: -1, code: '411', needs: 'lease' },
  deposit_in: { sign: 1, code: '165', needs: 'lease' },
  deposit_out: { sign: -1, code: '165', needs: 'lease' },
  other_income: { sign: 1, code: '758', line: '3' },
  capital: { sign: 1, code: '101', needs: 'associate' },
  current_in: { sign: 1, code: '455', needs: 'associate' },
  current_out: { sign: -1, code: '455', needs: 'associate' },
  loan_in: { sign: 1, code: '164', needs: 'loan' },
  loan_payment: { sign: -1, code: '164', needs: 'loan' },
  management: { sign: -1, code: '622', line: '6', recoverable: true },
  insurance: { sign: -1, code: '616', line: '8' },
  repairs: { sign: -1, code: '615', line: '9', recoverable: true },
  utilities: { sign: -1, code: '606', line: '9', recoverable: true },
  property_tax: { sign: -1, code: '635', line: '12', recoverable: true },
  condo_provisions: { sign: -1, code: '614', line: '13', recoverable: true },
  bank_fees: { sign: -1, code: '627' },
  purchase: { sign: -1, code: '213', needs: 'property' },
  acquisition_fees: { sign: -1, code: '622' },
  works: { sign: -1, code: '213', needs: 'property' },
  sale: { sign: 1, code: '757', needs: 'property' },
  corporate_tax: { sign: -1, code: '444' },
  dividends: { sign: -1, code: '457', needs: 'associate' },
  other_expense: { sign: -1, code: '658' }
};

/** Suggested components of a building: part of its value without the land, and years of depreciation. */
export const COMPONENTS = [
  { component: 'structure', part: 50, years: 50 },
  { component: 'facade', part: 15, years: 25 },
  { component: 'installations', part: 20, years: 20 },
  { component: 'fittings', part: 15, years: 12 }
];

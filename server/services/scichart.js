/** Default accounts of an SCI, from the general chart of accounts applied since 2025. */
export const SCI_NUMBERS = [
  ['101', 'Capital', 'advance'],
  ['1068', 'Autres réserves', 'advance'],
  ['108', 'Compte de l\'exploitant', 'advance'],
  ['110', 'Report à nouveau (solde créditeur)', 'advance'],
  ['119', 'Report à nouveau (solde débiteur)', 'advance'],
  ['120', 'Résultat de l\'exercice (bénéfice)', 'advance'],
  ['129', 'Résultat de l\'exercice (perte)', 'advance'],
  ['164', 'Emprunts auprès des établissements de crédit', 'advance'],
  ['165', 'Dépôts et cautionnements reçus', 'advance'],
  ['211', 'Terrains', 'asset'],
  ['213', 'Constructions', 'asset'],
  ['2184', 'Mobilier', 'asset'],
  ['2813', 'Amortissements des constructions', 'asset'],
  ['28184', 'Amortissements du mobilier', 'asset'],
  ['401', 'Fournisseurs', 'thirdparty'],
  ['411', 'Locataires', 'thirdparty'],
  ['4118', 'Plateformes et voyageurs', 'thirdparty'],
  ['444', 'État - Impôts sur les bénéfices', 'thirdparty'],
  ['44551', 'TVA à décaisser', 'thirdparty'],
  ['44562', 'TVA déductible sur immobilisations', 'thirdparty'],
  ['44566', 'TVA déductible sur autres biens et services', 'thirdparty'],
  ['44567', 'Crédit de TVA à reporter', 'thirdparty'],
  ['44571', 'TVA collectée', 'thirdparty'],
  ['4478', 'Taxe de séjour à reverser', 'thirdparty'],
  ['455', 'Associés - Comptes courants', 'thirdparty'],
  ['457', 'Associés - Dividendes à payer', 'thirdparty'],
  ['467', 'Autres comptes débiteurs ou créditeurs', 'thirdparty'],
  ['512', 'Banques', 'financial'],
  ['606', 'Eau, énergie et fournitures', 'expense'],
  ['611', 'Ménage, linge et accueil', 'expense'],
  ['614', 'Charges locatives et de copropriété', 'expense'],
  ['615', 'Entretien et réparations', 'expense'],
  ['616', 'Primes d\'assurance', 'expense'],
  ['622', 'Rémunérations d\'intermédiaires et honoraires', 'expense'],
  ['6222', 'Commissions des plateformes', 'expense'],
  ['6226', 'Honoraires comptables et juridiques', 'expense'],
  ['627', 'Services bancaires', 'expense'],
  ['635', 'Impôts et taxes', 'expense'],
  ['646', 'Cotisations sociales personnelles de l\'exploitant', 'expense'],
  ['657', 'Valeurs comptables des immobilisations cédées', 'expense'],
  ['658', 'Charges diverses de gestion courante', 'expense'],
  ['661', 'Charges d\'intérêts', 'expense'],
  ['681', 'Dotations aux amortissements', 'expense'],
  ['695', 'Impôts sur les bénéfices', 'expense'],
  ['706', 'Loyers', 'income'],
  ['7061', 'Locations de courte durée', 'income'],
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
 * - vat: account of the VAT when the company has to declare it
 * - regimes: only for these tax regimes
 */
const COMPANIES = ['ir', 'is'];

export const CATEGORIES = {
  rent: { sign: 1, code: '411', needs: 'lease' },
  rent_refund: { sign: -1, code: '411', needs: 'lease' },
  deposit_in: { sign: 1, code: '165', needs: 'lease' },
  deposit_out: { sign: -1, code: '165', needs: 'lease' },
  seasonal_payout: { sign: 1, code: '4118' },
  seasonal_refund: { sign: -1, code: '4118' },
  other_income: { sign: 1, code: '758', line: '3', vat: '44571' },
  // Of one owner, or of all of them according to their shares
  owner_in: { sign: 1, code: '108', optional: 'associate', regimes: ['bic'] },
  owner_out: { sign: -1, code: '108', optional: 'associate', regimes: ['bic'] },
  capital: { sign: 1, code: '101', needs: 'associate', regimes: COMPANIES },
  current_in: { sign: 1, code: '455', needs: 'associate', regimes: COMPANIES },
  current_out: { sign: -1, code: '455', needs: 'associate', regimes: COMPANIES },
  loan_in: { sign: 1, code: '164', needs: 'loan' },
  loan_payment: { sign: -1, code: '164', needs: 'loan' },
  management: { sign: -1, code: '622', line: '6', recoverable: true, vat: '44566' },
  fees: { sign: -1, code: '6226', line: '6', vat: '44566' },
  platform_fees: { sign: -1, code: '6222', line: '6', vat: '44566' },
  services: { sign: -1, code: '611', line: '6', vat: '44566' },
  insurance: { sign: -1, code: '616', line: '8' },
  repairs: { sign: -1, code: '615', line: '9', recoverable: true, vat: '44566' },
  utilities: { sign: -1, code: '606', line: '9', recoverable: true, vat: '44566' },
  property_tax: { sign: -1, code: '635', line: '12', recoverable: true },
  condo_provisions: { sign: -1, code: '614', line: '13', recoverable: true },
  bank_fees: { sign: -1, code: '627', vat: '44566' },
  purchase: { sign: -1, code: '213', needs: 'property', vat: '44562' },
  acquisition_fees: { sign: -1, code: '622', vat: '44566' },
  works: { sign: -1, code: '213', needs: 'property', vat: '44562' },
  furniture: { sign: -1, code: '2184', vat: '44562' },
  sale: { sign: 1, code: '757', needs: 'property' },
  // Money that a payment provider transfers to the bank account
  online_payout: { sign: 1, code: '467', hidden: true },
  online_debit: { sign: -1, code: '467', hidden: true },
  vat_payment: { sign: -1, code: '44551' },
  vat_refund: { sign: 1, code: '44567' },
  tourist_tax: { sign: -1, code: '4478' },
  social_contributions: { sign: -1, code: '646', regimes: ['bic'] },
  corporate_tax: { sign: -1, code: '444', regimes: ['is'] },
  dividends: { sign: -1, code: '457', needs: 'associate', regimes: COMPANIES },
  other_expense: { sign: -1, code: '658', vat: '44566' }
};

/** Accounts of a fixed asset and of its depreciation. */
export const getAssetCodes = (component) => {
  if (component === 'furniture') {
    return { code: '2184', depreciation: '28184' };
  }
  return { code: component === 'land' ? '211' : '213', depreciation: '2813' };
};
export const ASSET_CODES = ['211', '213', '2184'];

/** Suggested components of a building: part of its value without the land, and years of depreciation. */
export const COMPONENTS = [
  { component: 'structure', part: 50, years: 50 },
  { component: 'facade', part: 15, years: 25 },
  { component: 'installations', part: 20, years: 20 },
  { component: 'fittings', part: 15, years: 12 }
];

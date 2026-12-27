import { InvalidRequestError } from './errors.js';

const CLASSES = { 1: 'advance', 4: 'thirdparty', 5: 'financial', 6: 'expense', 7: 'income' };

/** Default accounts of a condominium (French decree 2005-240): [code, French label, English label]. The codes are the same in both regions, as the closing and the reports use them. */
const NUMBERS = [
  ['10', 'Provisions et avances', 'Provisions and advances'],
  ['102', 'Provisions pour travaux décidés', 'Provisions for approved works'],
  ['103', 'Avances', 'Advances'],
  ['105', 'Fonds travaux', 'Works fund'],
  ['12', 'Solde en attente sur travaux et opérations exceptionnelles', 'Pending balance of works and exceptional operations'],
  ['13', 'Subventions', 'Grants'],
  ['131', 'Subventions accordées en instance de versement', 'Grants awarded, not paid yet'],
  ['40', 'Fournisseurs', 'Suppliers'],
  ['401', 'Factures parvenues', 'Invoices received'],
  ['408', 'Factures non parvenues', 'Invoices not received yet'],
  ['409', 'Fournisseurs débiteurs', 'Suppliers in debit'],
  ['42', 'Personnel', 'Staff'],
  ['43', 'Sécurité sociale et autres organismes sociaux', 'Social security and other social bodies'],
  ['431', 'Sécurité sociale', 'Social security'],
  ['432', 'Autres organismes sociaux', 'Other social bodies'],
  ['44', 'Etat et collectivités territoriales', 'State and local authorities'],
  ['441', 'Etat et autres organismes - subventions à recevoir', 'State and other bodies - grants receivable'],
  ['442', 'Etat - impôts et versements assimilés', 'State - taxes and similar payments'],
  ['443', 'Collectivités territoriales - aides', 'Local authorities - aid'],
  ['45', 'Collectivité des copropriétaires', 'All co-owners'],
  ['450', 'Copropriétaire individualisé', 'Individual co-owner'],
  ['459', 'Copropriétaire - créances douteuses', 'Co-owner - doubtful debts'],
  ['46', 'Débiteurs et créditeurs divers', 'Other debtors and creditors'],
  ['461', 'Débiteurs divers', 'Other debtors'],
  ['462', 'Créditeurs divers', 'Other creditors'],
  ['47', 'Compte d\'attente', 'Suspense account'],
  ['471', 'Compte en attente d\'imputation débiteur', 'Suspense account, debit'],
  ['472', 'Compte en attente d\'imputation créditeur', 'Suspense account, credit'],
  ['48', 'Compte de régularisation', 'Accruals and deferrals'],
  ['486', 'Charges payées d\'avance', 'Prepaid expenses'],
  ['487', 'Produits encaissés d\'avance', 'Income received in advance'],
  ['49', 'Dépréciation des comptes de tiers', 'Impairment of third-party accounts'],
  ['491', 'Copropriétaires', 'Co-owners'],
  ['492', 'Personnes autres que les copropriétaires', 'Persons other than the co-owners'],
  ['50', 'Fonds placés', 'Invested funds'],
  ['501', 'Compte à terme', 'Term deposit'],
  ['502', 'Autre compte', 'Other account'],
  ['51', 'Banques, ou fonds disponibles en banque pour le syndicat', 'Banks, or funds available at the bank'],
  ['512', 'Banques', 'Banks'],
  ['514', 'Chèques postaux', 'Postal accounts'],
  ['53', 'Caisse', 'Cash'],
  ['60', 'Achats de matières et fournitures', 'Purchases of materials and supplies'],
  ['601', 'Eau', 'Water'],
  ['602', 'Electricité', 'Electricity'],
  ['603', 'Chauffage, énergie et combustibles', 'Heating, energy and fuel'],
  ['604', 'Achats produits d\'entretien et petits équipements', 'Cleaning products and small equipment'],
  ['605', 'Matériel', 'Equipment'],
  ['606', 'Fournitures', 'Supplies'],
  ['61', 'Services extérieurs', 'External services'],
  ['611', 'Nettoyage des locaux', 'Cleaning of the premises'],
  ['612', 'Locations immobilières', 'Property rentals'],
  ['613', 'Locations mobilières', 'Equipment rentals'],
  ['614', 'Contrats de maintenance', 'Maintenance contracts'],
  ['615', 'Entretien et petites réparations', 'Upkeep and small repairs'],
  ['616', 'Primes d\'assurances', 'Insurance premiums'],
  ['62', 'Frais d\'administration et honoraires', 'Administration costs and fees'],
  ['621', 'Rémunérations du syndic sur gestion copropriété', 'Manager\'s remuneration'],
  ['622', 'Autres honoraires du syndic', 'Other fees of the manager'],
  ['623', 'Rémunérations de tiers intervenants', 'Fees of third parties'],
  ['624', 'Frais du conseil syndical', 'Costs of the co-owners\' council'],
  ['63', 'Impôts - taxes et versements assimilés', 'Taxes and similar payments'],
  ['632', 'Taxe de balayage', 'Street cleaning tax'],
  ['633', 'Taxe foncière', 'Property tax'],
  ['634', 'Autres impôts et taxes', 'Other taxes'],
  ['64', 'Frais de personnel', 'Staff costs'],
  ['641', 'Salaires', 'Wages'],
  ['642', 'Charges sociales et organismes sociaux', 'Social contributions'],
  ['643', 'Taxe sur les salaires', 'Payroll tax'],
  ['644', 'Autres (médecine du travail, mutuelles, etc...)', 'Other (occupational health, health insurance, etc.)'],
  ['66', 'Charges financières des emprunts, agios ou autres', 'Financial costs of loans, bank charges and others'],
  ['661', 'Remboursement d\'annuités d\'emprunt', 'Loan repayments'],
  ['662', 'Autres charges financières et agios', 'Other financial costs and bank charges'],
  ['67', 'Charges pour travaux et opérations exceptionnelles', 'Works and exceptional operations'],
  ['671', 'Travaux décidés par l\'assemblée générale', 'Works approved by the general meeting'],
  ['672', 'Travaux urgents', 'Urgent works'],
  ['673', 'Etudes techniques, diagnostic, consultation', 'Technical studies, surveys, advice'],
  ['677', 'Pertes sur créances irrécouvrables', 'Losses on bad debts'],
  ['678', 'Charges exceptionnelles', 'Exceptional expenses'],
  ['68', 'Dotations aux dépréciations sur créances douteuses', 'Impairment of doubtful debts'],
  ['70', 'Appels de fonds', 'Calls for funds'],
  ['701', 'Provisions sur opérations courantes', 'Provisions for current operations'],
  ['702', 'Provisions sur travaux de l\'article 14-2 et opérations exceptionnelles', 'Provisions for works and exceptional operations'],
  ['703', 'Avances', 'Advances'],
  ['704', 'Remboursements d\'annuités d\'emprunts', 'Repayments of loans by the co-owners'],
  ['705', 'Affectation du fonds de travaux', 'Use of the works fund'],
  ['71', 'Autres produits', 'Other income'],
  ['711', 'Subventions', 'Grants'],
  ['712', 'Emprunts', 'Loans'],
  ['713', 'Indemnités d\'assurances', 'Insurance compensation'],
  ['714', 'Produits divers (dont intérêts légaux dus par les copropriétaires)', 'Other income (including legal interest owed by the co-owners)'],
  ['715', 'Produits financiers', 'Financial income'],
  ['718', 'Produits exceptionnels', 'Exceptional income'],
  ['78', 'Reprises de dépréciations sur créances douteuses', 'Reversals of impairment of doubtful debts']
];

/** [code, account of the expense, account which pays it, French label, English label] */
const CATEGORIES = [
  ['water', '601', '401', 'Eau', 'Water'],
  ['electricity', '602', '401', 'Electricité', 'Electricity'],
  ['heating', '603', '401', 'Chauffage', 'Heating'],
  ['services', '623', '401', 'Services et logiciels de gestion', 'Management services and software'],
  ['agios', '662', '512', 'Frais bancaires', 'Bank charges']
];

const REGIONS = ['fr', 'en'];
/** The one which is asked, or all of them. */
export function getRegions(region) {
  if (region !== undefined && !REGIONS.includes(region)) {
    throw new InvalidRequestError('Unknown region.');
  }
  return region === undefined ? REGIONS : [region];
}
export const getClass = (code) => CLASSES[code[0]];
const pick = (region, fr, en) => (region === 'fr' ? fr : en);

/** The parents come first. */
export const getDefaultNumbers = (region) => NUMBERS.map(([code, fr, en]) => ({ code, region, nclass: getClass(code), label: pick(region, fr, en), ...(code.length > 2 && { parentcode: code.slice(0, 2) }) }))
  .sort((a, b) => a.code.length - b.code.length);

export const getDefaultCategories = (region) => CATEGORIES.map(([code, debit, credit, fr, en]) => ({ code, region, debit, credit, label: pick(region, fr, en) }));

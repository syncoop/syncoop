import { formatAmount } from '@/plugins/format'
import { isFree, isFurnished } from '@/utils/lease'
import { REASONS } from '@/utils/letters'
import { formatDay, getLessorName } from '@/utils/sci'

const ENERGY = { private: 'individuel', collective: 'collectif' }
const WATER = { private: 'individuelle', collective: 'collective' }
const HOUSING = { single: 'individuel', collective: 'collectif' }
const getAddress = address => address ? address.street + ', ' + address.postalcode + ' ' + address.city : ''
/** A company with its number, or the person who rents in their own name. */
const getLessor = (condo, owners) => {
  const { company = {} } = condo
  const isOwner = company.regime === 'bic'
  if (owners) {
    const isJoint = owners.every(({ quota }) => quota) // Not between a usufructuary and a bare owner
    const names = owners.map(({ name, quota }) => !isJoint ? name : name + ' (' + (Math.round(quota * 10000) / 100).toLocaleString('fr-FR') + ' %)')
    return 'Bailleurs' + (isJoint ? ', propriétaires en indivision' : '') + ' : ' + new Intl.ListFormat('fr').format(names) + (company.siren ? ', SIREN ' + company.siren : '') + ', ' + getAddress(company.address) + '.'
  }
  return 'Bailleur : ' + getLessorName(condo) + (isOwner ? '' : ', société civile immobilière') + (company.siren ? ', SIREN ' + company.siren : '') + ', ' + getAddress(company.address) + (company.manager && !isOwner ? ', représentée par ' + company.manager : '') + '.'
}
const money = value => formatAmount(value) + ' €'

/** The leases which end by themselves: for a student, or a mobility lease. */
function getLimitedDuration ({ kind, startdate, enddate }, { reason }, clauses) {
  const period = 'Le contrat prend effet le ' + formatDay(startdate) + ' et se termine le ' + formatDay(enddate) + '.'
  const leave = clauses.preavisCourt
  return kind === 'student'
    ? [period, clauses.etudiant, leave]
    : [
        clauses.mobilite, period,
        'Motif justifiant le bénéfice du bail mobilité : le locataire est ' + (REASONS[reason] || '____________________') + ' à la date de prise d\'effet du bail.',
        clauses.dureeMobilite, leave
      ]
}

function getDwellingArticles ({ letter: { lease, property, values, clauses }, condo, tenant }) {
  const { figures } = values
  const { kind } = lease
  const furnished = isFurnished(lease)
  const isMobility = kind === 'mobility'
  const phones = values.phones ? ['Téléphones (facultatif) : ' + values.phones] : []
  return [
    {
      title: 'Parties',
      lines: [
        getLessor(condo, values.owners),
        ...(values.agent ? ['Mandataire du bailleur : ' + values.agent] : []), 'Locataire : ' + tenant + '.', ...phones
      ]
    },
    {
      title: 'Logement',
      lines: [
        'Adresse : ' + getAddress(property?.address) + (property?.building ? ' (' + property.label + ')' : '') + '. Identifiant fiscal du logement : ' + (values.taxid || '____________________') + '.',
        'Habitat ' + HOUSING[values.housing] + ', période de construction : ' + values.built + ', ' + values.rooms + ' pièce(s) principale(s), surface habitable : ' + (property?.area || '______') + ' m².',
        'Chauffage ' + (ENERGY[values.heating] || '______') + ', eau chaude ' + (WATER[values.water] || '______') + '.',
        'Classe du diagnostic de performance énergétique : ' + (property?.energyclass || '______') + '. En France métropolitaine, un logement décent a au moins la classe F depuis le 1er janvier 2025, la classe E à compter du 1er janvier 2028 et la classe D à compter du 1er janvier 2034.',
        ...(values.description ? ['Description : ' + values.description] : []), ...(values.equipment ? ['Équipements : ' + values.equipment] : []), ...(values.annexes ? ['Locaux accessoires : ' + values.annexes] : []),
        ...(furnished ? [clauses.mobilier] : []),
        'Destination : usage d\'habitation' + (isMobility ? '' : ', à titre de résidence principale du locataire') + '.' + (values.servitude ? ' Le logement est soumis à la servitude de résidence principale de l\'article L. 151-14-1 du code de l\'urbanisme : il ne peut être utilisé qu\'à titre de résidence principale.' : '')
      ]
    },
    {
      title: 'Date de prise d\'effet et durée',
      lines: isMobility || kind === 'student' ? getLimitedDuration(lease, values, clauses) : [
        'Le contrat prend effet le ' + formatDay(lease.startdate) + ' pour une durée de ' + values.years + ' an(s).',
        furnished
          ? clauses.reconductionMeuble
          : clauses.reconductionVide
      ]
    },
    {
      title: 'Conditions financières',
      lines: [
        'Loyer : ' + money(figures.rent) + ' par mois, payable d\'avance le ' + (lease.paymentday === 1 ? '1er' : lease.paymentday) + ' de chaque mois.' + (values.reference ? ' ' + values.reference : ''),
        ...(values.previousrent ? ['Dernier loyer du précédent locataire, s\'il a quitté le logement depuis moins de dix-huit mois : ' + values.previousrent] : []),
        'Charges : ' + money(figures.charges) + ' par mois, ' + (lease.flatcharges ? 'sous la forme d\'un forfait, sans régularisation.' : 'à titre de provisions, avec une régularisation chaque année.'),
        lease.index
          ? 'Révision : le loyer est révisé chaque année à la date anniversaire du contrat, selon l\'évolution de l\'indice de référence des loyers. Trimestre de référence : ' + lease.index.quarter + ', valeur ' + lease.index.value + '.'
          : 'Révision : le loyer n\'est pas révisé' + (isMobility ? ' pendant la durée du bail.' : '.'),
        ...(values.energycost ? ['Montant estimé des dépenses annuelles d\'énergie pour un usage standard : ' + values.energycost] : [])
      ]
    },
    { title: 'Travaux', lines: [values.works || clauses.travauxLogement] },
    {
      title: 'Garanties',
      lines: isMobility ? [clauses.depotMobilite] : ['Dépôt de garantie : ' + money(figures.deposit) + '. Il est rendu dans le mois qui suit la remise des clés si l\'état des lieux de sortie est conforme à celui d\'entrée, et dans les deux mois sinon, après déduction des sommes dues et justifiées.']
    },
    ...(lease.tenants.length > 1 && !isMobility ? [{ title: 'Clause de solidarité', lines: [clauses.solidarite] }] : []),
    {
      title: 'Clause résolutoire',
      lines: [
        clauses.resiliationLogement,
        clauses.cheque,
        clauses.assurance
      ]
    },
    ...(values.clauses ? [{ title: 'Conditions particulières', lines: [values.clauses] }] : []),
    {
      title: 'Annexes',
      lines: [
        'Dossier de diagnostic technique (performance énergétique, plomb avant 1949, électricité et gaz de plus de quinze ans, risques, bruit), notice d\'information relative aux droits et obligations, état des lieux d\'entrée, attestation d\'assurance du locataire,'
        + (furnished ? ' inventaire et état détaillé du mobilier,' : '') + (values.housing === 'collective' ? ' extraits du règlement de copropriété,' : '') + ' et, s\'il y a lieu, acte de cautionnement et autorisation préalable de mise en location.'
      ]
    }
  ]
}

const getPremises = property => (property?.label || '') + ', ' + getAddress(property?.address) + (property?.area ? ', ' + property.area + ' m²' : '') + '.'
const getPaymentDay = ({ paymentday }) => (paymentday === 1 ? '1er' : paymentday) + ' de chaque mois'
const getRent = (lease, { rent, charges }) => 'Loyer mensuel : ' + money(rent) + (lease.vat ? ' hors taxe, augmenté de la TVA au taux de ' + lease.vat + ' %, pour laquelle le bailleur a opté' : '') + ', payable d\'avance le ' + getPaymentDay(lease) + '.'
  + (charges > 0 ? (lease.flatcharges ? ' Forfait' : ' Provision') + ' mensuel' + (lease.flatcharges ? '' : 'le') + ' pour charges : ' + money(charges) + (lease.vat ? ' hors taxe' : '') + (lease.flatcharges ? ', sans régularisation.' : ', régularisée chaque année.') : '')
const getIndex = ({ index }) => index ? ['Le loyer est indexé chaque année sur l\'indice ' + index.type + ', trimestre de référence ' + index.quarter + ', valeur ' + index.value + ', à la hausse comme à la baisse.'] : []

/** Contract without special law: second home, housing for a company, parking space, land... */
function getFreeArticles ({ letter: { lease, property, values, clauses }, condo, tenant }) {
  const { figures } = values
  const isParking = lease.kind === 'parking'
  const isDwelling = property?.type === 'dwelling'
  const notice = values.notice > 0 ? ' avec un préavis de ' + values.notice + ' mois' : ' sans préavis'
  return [
    { title: 'Parties', lines: [getLessor(condo, values.owners), ...(values.agent ? ['Mandataire du bailleur : ' + values.agent] : []), 'Locataire : ' + tenant + '.', ...(values.phones ? ['Téléphones : ' + values.phones] : [])] },
    {
      title: isParking ? 'Emplacement et destination' : 'Bien loué et destination',
      lines: [
        getPremises(property), ...[values.description, values.equipment, values.annexes].filter(Boolean),
        isParking ? clauses.stationnement : 'Usage : ' + values.use + '.',
        ...(isParking && !isFurnished(lease) ? [clauses.parkingIndependant] : []),
        ...(isDwelling ? [clauses.residenceSecondaire] : []),
        ...(isDwelling && isFurnished(lease) ? [clauses.inventaire] : [])
      ]
    },
    {
      title: 'Durée',
      lines: lease.enddate
        ? ['Le contrat prend effet le ' + formatDay(lease.startdate) + ' et se termine le ' + formatDay(lease.enddate) + ', sans congé ni reconduction tacite.', 'Avant ce terme, le locataire peut y mettre fin' + notice + '.']
        : ['Le contrat prend effet le ' + formatDay(lease.startdate) + ' pour une durée de ' + values.months + ' mois. Il est ensuite reconduit tacitement pour la même durée.', 'Le locataire peut y mettre fin à tout moment, et le bailleur à la fin de chaque période,' + notice + ', par lettre recommandée avec demande d\'avis de réception.']
    },
    { title: 'Loyer et garantie', lines: [getRent(lease, figures), ...getIndex(lease), figures.deposit > 0 ? 'Dépôt de garantie : ' + money(figures.deposit) + ', rendu dans les deux mois qui suivent la remise des clés ou des moyens d\'accès, après déduction des sommes dues et justifiées.' : 'Aucun dépôt de garantie n\'est demandé.'] },
    {
      title: 'Obligations du locataire',
      lines: ['Le locataire paie le loyer aux termes convenus, use des lieux raisonnablement et selon leur destination, les entretient et répond des dégradations. Il s\'assure contre les risques dont il répond' + (isParking ? ' et assure ses véhicules' : ' et en justifie chaque année') + '. Il ne peut ni sous-louer ni céder le contrat sans l\'accord écrit du bailleur.']
    },
    { title: 'Clause résolutoire', lines: [clauses.resiliationLibre] },
    ...(values.works ? [{ title: 'Travaux', lines: [values.works] }] : []),
    ...(values.clauses ? [{ title: 'Conditions particulières', lines: [values.clauses] }] : []),
    { title: 'Droit applicable et annexes', lines: ['Le contrat est soumis aux articles 1708 et suivants du code civil. ' + (isParking ? 'Annexe : liste des clés, badges et télécommandes remis.' : 'Annexes, selon le bien : état des lieux d\'entrée, inventaire, diagnostics techniques et état des risques.')] }
  ]
}

const getDuration = ({ kind, startdate, enddate }, { years }, clauses) => ({
  professional: [
    'Le bail professionnel est conclu pour ' + years + ' ans à compter du ' + formatDay(startdate) + '. À son terme, il est reconduit tacitement pour la même durée.',
    clauses.congeProfessionnel
  ],
  shortterm: [
    'Le bail est conclu du ' + formatDay(startdate) + ' au ' + formatDay(enddate) + '. Les parties dérogent au statut des baux commerciaux, comme l\'article L. 145-5 du code de commerce le permet : le preneur n\'a ni droit au renouvellement, ni indemnité d\'éviction.',
    clauses.derogatoire
  ]
}[kind] || ['Le bail est conclu pour ' + years + ' ans à compter du ' + formatDay(startdate) + '. Le preneur peut donner congé à l\'expiration de chaque période de trois ans, avec un préavis de six mois, par lettre recommandée avec demande d\'avis de réception ou par acte de commissaire de justice.'])

/** Commercial, professional and derogatory leases. */
function getCommercialArticles ({ letter: { lease, property, values, clauses }, condo, tenant }) {
  const { figures } = values
  const isProfessional = lease.kind === 'professional'
  const isCommercial = !isProfessional && lease.kind !== 'shortterm'
  const isTrade = isCommercial && !!values.trade
  return [
    {
      title: 'Parties',
      lines: [getLessor(condo, values.owners), 'Preneur : ' + tenant + '.', ...(values.phones ? ['Téléphones : ' + values.phones] : [])]
    },
    {
      title: 'Locaux et destination',
      lines: [getPremises(property), ...[values.description, values.equipment, values.annexes].filter(Boolean), 'Activité autorisée : ' + values.activity + '.']
    },
    {
      title: 'Durée',
      lines: getDuration(lease, values, clauses)
    },
    {
      title: 'Loyer et charges',
      lines: [
        getRent(lease, figures),
        ...(lease.index ? getIndex(lease) : [isCommercial ? 'Le loyer est révisé dans les conditions légales.' : 'Le loyer n\'est pas révisé.']),
        'Répartition des charges, impôts, taxes et redevances' + (isCommercial ? ' (article L. 145-40-2 du code de commerce)' : '') + ' : ' + (values.sharing || '______________________________') + ' Les grosses réparations de l\'article 606 du code civil et les honoraires de gestion des loyers restent à la charge du bailleur.',
        'Dépôt de garantie : ' + money(figures.deposit) + '.' + (isTrade ? ' Il ne dépasse pas un trimestre de loyer, et il est rendu au plus tard trois mois après la remise des clés, après déduction des sommes dues et justifiées.' : '')
      ]
    },
    { title: 'Travaux', lines: [values.works || (!isCommercial && 'Aucuns travaux ne sont prévus.') || clauses.travauxCommerce] },
    { title: 'Obligations du preneur', lines: ['Le preneur exploite les locaux conformément à leur destination, les entretient, s\'assure contre les risques locatifs et en justifie chaque année. ' + (isCommercial ? 'La sous-location et la cession du seul droit au bail sont soumises' : 'La sous-location et la cession du bail sont soumises') + ' à l\'accord écrit du bailleur.'] },
    { title: 'Clause résolutoire', lines: [clauses.resiliationCommerce] },
    ...(values.clauses ? [{ title: 'Conditions particulières', lines: [values.clauses] }] : []),
    { title: 'Annexes', lines: ['État des lieux d\'entrée, diagnostic de performance énergétique, état des risques, dossier amiante, ' + (isCommercial ? 'inventaire des charges, états des travaux, et annexe environnementale au-delà de 2 000 m² de bureaux ou de commerces.' : 'et inventaire des charges.')] }
  ]
}

/** Articles of the contract. They are a model: a lawyer should read it before its first use. */
export const getLeaseArticles = options => (isFree(options.letter.lease) ? getFreeArticles : (options.letter.property?.type === 'dwelling' ? getDwellingArticles : getCommercialArticles))(options)

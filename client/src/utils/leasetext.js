import { formatAmount } from '@/plugins/format'
import { isFurnished } from '@/utils/lease'
import { REASONS } from '@/utils/letters'
import { formatDay, getLessorName } from '@/utils/sci'

const ENERGY = { private: 'individuel', collective: 'collectif' }
const WATER = { private: 'individuelle', collective: 'collective' }
const HOUSING = { single: 'individuel', collective: 'collectif' }
const getAddress = address => address ? address.street + ', ' + address.postalcode + ' ' + address.city : ''
/** A company with its number, or the person who rents in their own name. */
const getLessor = condo => {
  const { company = {} } = condo
  const isOwner = company.regime === 'bic'
  return 'Bailleur : ' + getLessorName(condo) + (isOwner ? '' : ', société civile immobilière') + (company.siren ? ', SIREN ' + company.siren : '') + ', ' + getAddress(company.address) + (company.manager && !isOwner ? ', représentée par ' + company.manager : '') + '.'
}
const money = value => formatAmount(value) + ' €'

/** The leases which end by themselves: for a student, or a mobility lease. */
function getLimitedDuration ({ kind, startdate, enddate }, { reason }) {
  const period = 'Le contrat prend effet le ' + formatDay(startdate) + ' et se termine le ' + formatDay(enddate) + '.'
  const leave = 'Le locataire peut le résilier à tout moment avec un préavis d\'un mois.'
  return kind === 'student'
    ? [period, 'Le locataire étant étudiant, la durée est réduite à neuf mois. Le contrat n\'est pas reconduit tacitement à son terme.', leave]
    : [
        'Le présent contrat est un bail mobilité, régi par les dispositions du titre Ier ter de la loi n° 89-462 du 6 juillet 1989 tendant à améliorer les rapports locatifs.', period,
        'Motif justifiant le bénéfice du bail mobilité : le locataire est ' + (REASONS[reason] || '____________________') + ' à la date de prise d\'effet du bail.',
        'Il ne peut être ni renouvelé ni reconduit. Sa durée peut être modifiée une fois par avenant, sans dépasser dix mois au total.', leave
      ]
}

function getDwellingArticles ({ letter: { lease, property, values }, condo, tenant }) {
  const { figures } = values
  const { kind } = lease
  const furnished = isFurnished(lease)
  const isMobility = kind === 'mobility'
  const phones = values.phones ? ['Téléphones (facultatif) : ' + values.phones] : []
  return [
    {
      title: 'Parties',
      lines: [
        getLessor(condo),
        ...(values.agent ? ['Mandataire du bailleur : ' + values.agent] : []), 'Locataire : ' + tenant + '.', ...phones
      ]
    },
    {
      title: 'Logement',
      lines: [
        'Adresse : ' + getAddress(property?.address) + '. Identifiant fiscal du logement : ' + (values.taxid || '____________________') + '.',
        'Habitat ' + HOUSING[values.housing] + ', période de construction : ' + values.built + ', ' + values.rooms + ' pièce(s) principale(s), surface habitable : ' + (property?.area || '______') + ' m².',
        'Chauffage ' + (ENERGY[values.heating] || '______') + ', eau chaude ' + (WATER[values.water] || '______') + '.',
        'Classe du diagnostic de performance énergétique : ' + (property?.energyclass || '______') + '. En France métropolitaine, un logement décent a au moins la classe F depuis le 1er janvier 2025, la classe E à compter du 1er janvier 2028 et la classe D à compter du 1er janvier 2034.',
        ...(values.description ? ['Description : ' + values.description] : []), ...(values.equipment ? ['Équipements : ' + values.equipment] : []), ...(values.annexes ? ['Locaux accessoires : ' + values.annexes] : []),
        ...(furnished ? ['Le logement est loué meublé, avec le mobilier décrit dans l\'inventaire annexé, qui comprend au moins les éléments fixés par le décret n° 2015-981 du 31 juillet 2015.'] : []),
        'Destination : usage d\'habitation' + (isMobility ? '' : ', à titre de résidence principale du locataire') + '.' + (values.servitude ? ' Le logement est soumis à la servitude de résidence principale de l\'article L. 151-14-1 du code de l\'urbanisme : il ne peut être utilisé qu\'à titre de résidence principale.' : '')
      ]
    },
    {
      title: 'Date de prise d\'effet et durée',
      lines: isMobility || kind === 'student' ? getLimitedDuration(lease, values) : [
        'Le contrat prend effet le ' + formatDay(lease.startdate) + ' pour une durée de ' + values.years + ' an(s).',
        furnished
          ? 'À son terme, il est reconduit tacitement pour un an. Le locataire peut le résilier à tout moment avec un préavis d\'un mois. Le bailleur peut y mettre fin à son terme, avec un préavis de trois mois, pour vendre le logement, ou pour un motif légitime et sérieux.'
          : 'À son terme, il est reconduit tacitement pour la même durée. Le locataire peut le résilier à tout moment avec un préavis de trois mois, réduit à un mois dans les cas prévus par la loi, notamment en zone tendue. Le bailleur peut y mettre fin à son terme, avec un préavis de six mois, pour vendre le logement, ou pour un motif légitime et sérieux.'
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
    { title: 'Travaux', lines: [values.works || 'Aucuns travaux d\'amélioration ou de mise en conformité n\'ont été effectués depuis la fin du dernier contrat de location.'] },
    {
      title: 'Garanties',
      lines: isMobility ? ['Le bailleur ne peut pas exiger de dépôt de garantie pour un bail mobilité.'] : ['Dépôt de garantie : ' + money(figures.deposit) + '. Il est rendu dans le mois qui suit la remise des clés si l\'état des lieux de sortie est conforme à celui d\'entrée, et dans les deux mois sinon, après déduction des sommes dues et justifiées.']
    },
    ...(lease.tenants.length > 1 && !isMobility ? [{ title: 'Clause de solidarité', lines: ['Les locataires sont tenus solidairement et indivisiblement des obligations du présent contrat.'] }] : []),
    {
      title: 'Clause résolutoire',
      lines: [
        'Le contrat de location est résilié de plein droit pour défaut de paiement du loyer ou des charges aux termes convenus' + (isMobility ? '' : ', ou pour non-versement du dépôt de garantie') + '. La clause de résiliation de plein droit ne produit effet que six semaines après la date d\'un commandement de payer demeuré infructueux.',
        'En cas de paiement par chèque, le loyer et les charges ne sont considérés comme réglés qu\'après son encaissement, et la présente clause s\'applique si le chèque est sans provision.',
        'Le contrat est également résilié de plein droit si le locataire n\'est pas assuré contre les risques locatifs, un mois après un commandement demeuré infructueux, ou en cas de troubles de voisinage constatés par une décision de justice passée en force de chose jugée.'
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

function getCommercialArticles ({ letter: { lease, property, values }, condo, tenant }) {
  const { figures } = values
  return [
    {
      title: 'Parties',
      lines: [getLessor(condo), 'Preneur : ' + tenant + '.', ...(values.phones ? ['Téléphones : ' + values.phones] : [])]
    },
    {
      title: 'Locaux et destination',
      lines: [(property?.label || '') + ', ' + getAddress(property?.address) + (property?.area ? ', ' + property.area + ' m²' : '') + '.', ...[values.description, values.equipment, values.annexes].filter(Boolean), 'Activité autorisée : ' + values.activity + '.']
    },
    {
      title: 'Durée',
      lines: ['Le bail est conclu pour ' + values.years + ' ans à compter du ' + formatDay(lease.startdate) + '. Le preneur peut donner congé à l\'expiration de chaque période de trois ans, avec un préavis de six mois, par lettre recommandée avec demande d\'avis de réception ou par acte de commissaire de justice.']
    },
    {
      title: 'Loyer et charges',
      lines: [
        'Loyer mensuel : ' + money(figures.rent) + (lease.vat ? ' hors taxe, augmenté de la TVA au taux de ' + lease.vat + ' %, pour laquelle le bailleur a opté' : '') + ', payable d\'avance le ' + (lease.paymentday === 1 ? '1er' : lease.paymentday) + ' de chaque mois. Provision mensuelle pour charges : ' + money(figures.charges) + (lease.vat ? ' hors taxe' : '') + ', régularisée chaque année.',
        lease.index ? 'Le loyer est indexé chaque année sur l\'indice ' + lease.index.type + ', trimestre de référence ' + lease.index.quarter + ', valeur ' + lease.index.value + ', à la hausse comme à la baisse.' : 'Le loyer est révisé dans les conditions légales.',
        'Répartition des charges, impôts, taxes et redevances (article L. 145-40-2 du code de commerce) : ' + (values.sharing || '______________________________') + ' Les grosses réparations de l\'article 606 du code civil et les honoraires de gestion des loyers restent à la charge du bailleur.',
        'Dépôt de garantie : ' + money(figures.deposit) + '.'
      ]
    },
    { title: 'Travaux', lines: [values.works || 'Le bailleur remet un état récapitulatif des travaux réalisés pendant les trois dernières années, et un état prévisionnel de ceux envisagés pendant les trois prochaines.'] },
    { title: 'Obligations du preneur', lines: ['Le preneur exploite les locaux conformément à leur destination, les entretient, s\'assure contre les risques locatifs et en justifie chaque année. La sous-location et la cession du seul droit au bail sont soumises à l\'accord écrit du bailleur.'] },
    { title: 'Clause résolutoire', lines: ['À défaut de paiement d\'une échéance ou d\'exécution d\'une obligation du bail, il est résilié de plein droit un mois après un commandement demeuré infructueux, qui mentionne ce délai.'] },
    ...(values.clauses ? [{ title: 'Conditions particulières', lines: [values.clauses] }] : []),
    { title: 'Annexes', lines: ['État des lieux d\'entrée, diagnostic de performance énergétique, état des risques, dossier amiante, inventaire des charges, états des travaux, et annexe environnementale au-delà de 2 000 m² de bureaux ou de commerces.'] }
  ]
}

/** Articles of the contract. They are a model: a lawyer should read it before its first use. */
export const getLeaseArticles = options => (options.letter.property?.type === 'dwelling' ? getDwellingArticles : getCommercialArticles)(options)

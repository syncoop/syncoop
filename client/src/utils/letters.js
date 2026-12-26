import { isFurnished, isLimited } from '@/utils/lease'

const YES_NO = ['heating', 'water']
/** Situations of a tenant which allow a mobility lease. */
export const REASONS = {
  training: 'en formation professionnelle', studies: 'en études supérieures', apprentice: 'en contrat d\'apprentissage', internship: 'en stage', volunteer: 'en engagement volontaire dans le cadre d\'un service civique',
  transfer: 'en mutation professionnelle', mission: 'en mission temporaire dans le cadre de son activité professionnelle'
}

/** What a furnished dwelling has at least (decree of July 31st, 2015). */
export function getFurniture () {
  return [
    'Literie avec couette ou couverture', 'Volets ou rideaux dans les chambres', 'Plaques de cuisson', 'Four ou four à micro-ondes', 'Réfrigérateur', 'Congélateur, ou compartiment à -6 °C au plus', 'Vaisselle pour les repas', 'Ustensiles de cuisine',
    'Table', 'Sièges', 'Étagères de rangement', 'Luminaires', 'Matériel d\'entretien ménager'
  ].map(label => ({ label, count: 1, state: 'good', comment: '' }))
}

/** Rooms which every dwelling has. The documents of a lease are in French, as the law which applies to them. */
export function getInspectionRooms () {
  const items = ['Sol', 'Murs', 'Plafond', 'Portes', 'Fenêtres et volets', 'Prises et éclairage']
  const rooms = [['Entrée', []], ['Séjour', []], ['Cuisine', ['Évier et robinetterie', 'Rangements', 'Ventilation']], ['Chambre', []], ['Salle de bains', ['Lavabo et robinetterie', 'Douche ou baignoire', 'Ventilation']], ['WC', ['Cuvette et chasse d\'eau']]]
  return {
    rooms: rooms.map(([name, others]) => ({ name, items: [...items, ...others].map(label => ({ label, state: 'good', comment: '' })) })),
    meters: ['Eau froide', 'Électricité'].map(label => ({ label, value: '' })),
    keys: [{ label: 'Porte d\'entrée', count: 2 }]
  }
}

/** What the lease does not know, and which has to be in the document. */
export function getLetterFields (t, kind, { property, lease }) {
  const field = (key, options = {}) => ({ key, label: t('sci.letters.field_' + key), ...options })
  const isDwelling = property?.type === 'dwelling'
  switch (kind) {
    case 'lease':
      return [
        ...(isDwelling
          ? [
              ...(lease.kind === 'mobility' ? [field('reason', { type: 'select', required: true, items: Object.keys(REASONS).map(value => ({ value, label: t('sci.letters.reason_' + value) })) })] : []),
              ...(isLimited(lease) ? [] : [field('years', { type: 'number', step: 1, min: 1, required: true, hint: t('sci.letters.field_years_help') })]),
              field('taxid', { hint: t('sci.letters.field_taxid_help') }),
              field('housing', { type: 'select', required: true, items: ['single', 'collective'].map(value => ({ value, label: t('sci.letters.housing_' + value) })) }),
              field('built', { required: true }),
              field('rooms', { type: 'number', step: 1, required: true }),
              ...YES_NO.map(key => field(key, { type: 'select', items: ['private', 'collective'].map(value => ({ value, label: t('sci.letters.energy_' + value) })) })),
              field('energycost', { hint: t('sci.letters.field_energycost_help') }),
              field('previousrent', { hint: t('sci.letters.field_previousrent_help') }),
              field('reference', { hint: t('sci.letters.field_reference_help') }),
              field('servitude', { type: 'checkbox' })
            ]
          : [
              field('years', { type: 'number', step: 1, min: 1, required: true, hint: t('sci.letters.field_years_commercial') }),
              field('activity', { required: true }),
              field('sharing', { type: 'textarea', hint: t('sci.letters.field_sharing_help') })
            ]),
        field('description', { type: 'textarea' }),
        field('equipment', { type: 'textarea' }),
        field('annexes', { type: 'textarea' }),
        field('works', { type: 'textarea' }),
        field('phones'),
        field('agent'),
        field('clauses', { type: 'textarea' }),
        field('place')
      ]
    case 'guarantee':
      return [
        field('guarantor', { required: true }), field('birth'), field('guarantoraddress', { required: true }), field('limit', { type: 'money', required: true }),
        field('until', { hint: t('sci.letters.field_until_help') }), field('place')
      ]
    case 'formalnotice':
      return [field('days', { type: 'number', step: 1, min: 1, required: true }), field('place')]
    default:
      return []
  }
}

export function getLetterValues (kind, { lease, property, regime }) {
  const isDwelling = property?.type === 'dwelling'
  const { rent = 0, charges = 0 } = lease.current || {}
  return {
    lease: { years: isDwelling ? (isFurnished(lease) ? 1 : (regime === 'bic' ? 3 : 6)) : 9, housing: 'collective', heating: 'private', water: 'private' },
    guarantee: { limit: Math.round((rent + charges) * 36) },
    formalnotice: { days: 8 }
  }[kind] || {}
}

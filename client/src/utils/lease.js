import { getLocale } from '@/plugins/format'

const FURNISHED = ['furnished', 'student', 'mobility']
const DURATIONS = { student: 9, mobility: 10, shortterm: 36 }
const PREMISES = ['commercial', 'professional', 'shortterm']

/** What the law allows for a property, with the most usual kind first. */
export function getLeaseKinds (type, regime) {
  if (type !== 'dwelling') {
    return { commercial: [...PREMISES, 'other'], parking: ['parking', 'other', ...PREMISES] }[type] || ['other', 'rural', 'parking', ...PREMISES]
  }
  return regime === 'bic' ? ['furnished', 'empty', 'student', 'mobility', 'other'] : ['empty', ...FURNISHED, 'other']
}
export const isFurnished = ({ kind, furnished }) => FURNISHED.includes(kind) || (isFree({ kind }) && !!furnished)
/** Without special law: the contract makes the rules. */
export const isFree = ({ kind }) => ['other', 'parking'].includes(kind)
/** Agreement needed in joint ownership (article 815-3 of the civil code): two thirds of the shares, or all of them for a shop, a workshop or a farm. */
export const getJointRule = ({ kind }, { type }) => ['commercial', 'shortterm', 'rural'].includes(kind) || (!kind && type === 'commercial') ? 'unanimity' : 'majority'
/** Farmland and farm buildings: a rent for a year, and no contract written here. */
export const isRural = ({ kind }) => kind === 'rural'
/** These leases end by themselves. */
export const isLimited = ({ kind }) => kind in DURATIONS

/** Names of the months, in the language of the user. */
export const getMonths = () => Array.from({ length: 12 }, (_, index) => ({ value: index + 1, label: new Date(Date.UTC(2000, index, 1)).toLocaleDateString(getLocale(), { month: 'long', timeZone: 'UTC' }) }))

/** The index of the farms has one value for each year, and the other ones for each quarter. */
export function getIndexFields (t, type, prefix = '') {
  const isYearly = type === 'INF'
  const series = { IRL: '001515333', ILC: '001532540', ILAT: '001617112' }[type]
  const keys = prefix ? [prefix + 'quarter', prefix + 'value'] : ['quarter', 'value']
  return [
    { key: keys[0], label: t(isYearly ? 'sci.rural.index_year' : 'sci.index_quarter'), required: true, hint: t(isYearly ? 'sci.rural.index_year_help' : 'sci.index_quarter_help') },
    {
      key: keys[1],
      label: t('sci.index_value'),
      type: 'number',
      required: true,
      hint: t(isYearly ? 'sci.rural.index_value_help' : 'sci.index_value_help'),
      hintLink: series && { href: 'https://www.insee.fr/fr/statistiques/serie/' + series, label: t('sci.index_source', { type }) }
    }
  ]
}

/** Fields shared by the creation and the update of a lease. */
export function getLeaseFields (t, { indextype, businessname, kind, aided, aiddirect, tenants = [] }, { type = 'dwelling', regime, invoiced = false, created = false } = {}) {
  const isDwelling = type === 'dwelling'
  const isFarm = isRural({ kind })
  // A rural lease stays one: its rent is for a year
  const kinds = getLeaseKinds(type, regime).filter(value => !created || isRural({ kind: value }) === isFarm)
  const professional = !isDwelling || kind === 'other'
  const isMobility = kind === 'mobility'
  return [
    { key: 'kind', label: t('sci.kind.title'), type: 'select', required: true, items: kinds.map(value => ({ value, label: t('sci.kind.' + value) })), hint: kind && t('sci.kind.' + kind + '_help') },
    ...(isFree({ kind }) && (isDwelling || regime === 'bic') ? [{ key: 'furnished', label: t('sci.kind.is_furnished'), hint: isDwelling ? undefined : t('sci.kind.is_furnished_help'), type: 'checkbox' }] : []),
    {
      key: 'tenants',
      label: t('sci.tenants'),
      type: 'people',
      columns: [
        { key: 'firstname', label: t('sci.firstname'), required: true },
        { key: 'lastname', label: t('sci.lastname'), required: true },
        { key: 'email', label: t('user.email'), type: 'email' },
        { key: 'phone', label: t('user.mobile'), type: 'tel' }
      ]
    },
    ...(professional || businessname ? [
      { key: 'businessname', label: t('sci.business'), hint: t('sci.business_help') },
      { key: 'businesssiren', label: t('sci.business_siren'), hint: t('sci.business_siren_help') }
    ] : []),
    ...(isFarm && !created ? [{ key: 'paymentmonths', label: t('sci.rural.months'), type: 'select', multiple: true, required: true, items: getMonths(), hint: t('sci.rural.months_help') }] : []),
    ...(isFarm && created ? [] : [{ key: 'paymentday', label: t('sci.paymentday'), type: 'number', step: 1, min: 1, max: 28, required: true }]),
    ...(isMobility ? [] : [
      { key: 'deposit', label: t('sci.deposit'), type: 'money', hint: ['empty', 'furnished', 'student', 'commercial'].includes(kind) ? t('sci.kind.deposit_' + kind) : undefined },
      { key: 'flatcharges', label: t('sci.kind.flatcharges'), type: 'checkbox', hint: t('sci.kind.flatcharges_help') }
    ]),
    { key: 'renewaldate', label: t(isFarm ? 'sci.rural.renewaldate' : 'sci.renewaldate'), type: 'date' },
    ...(isMobility ? [] : [{ key: 'indextype', label: t('sci.index'), type: 'select', items: (isFarm ? ['INF', 'IRL'] : ['IRL', 'ILC', 'ILAT']).map(value => ({ value, label: t('sci.index_' + value) })) }]),
    ...(indextype && !isMobility ? [
      ...getIndexFields(t, indextype, 'index')
    ] : []),
    ...(tenants.some(({ email }) => email) ? [
      { key: 'notices', label: t('sci.emails.notices'), type: 'checkbox', hint: t('sci.emails.notices_help') },
      { key: 'receipts', label: t('sci.emails.receipts'), type: 'checkbox', hint: t('sci.emails.receipts_help') }
    ] : []),
    ...(invoiced ? [{ key: 'einvoice', label: t('einvoice.auto'), type: 'checkbox', hint: t('einvoice.auto_help') }] : []),
    ...(isDwelling ? [{ key: 'aided', label: t('sci.aid.has'), hint: t('sci.aid.has_help'), type: 'checkbox' }] : []),
    ...(isDwelling && aided ? [
      { key: 'aidoffice', label: t('sci.aid.office'), type: 'select', required: true, items: ['caf', 'msa'].map(value => ({ value, label: t('sci.aid.' + value) })) },
      { key: 'aidnumber', label: t('sci.aid.claimnumber') },
      { key: 'aiddirect', label: t('sci.aid.direct'), hint: t('sci.aid.direct_help'), type: 'checkbox' },
      { key: 'aidamount', label: t('sci.aid.amount'), hint: t('sci.aid.amount_help'), type: 'money', required: !!aiddirect },
      ...(aiddirect ? [{ key: 'aidfrom', label: t('sci.aid.fromdate'), hint: t('sci.aid.fromdate_help'), type: 'date' }] : [])
    ] : []),
    { key: 'note', label: t('sci.note'), type: 'textarea' }
  ]
}

/** The fields of the housing benefit, from the lease. */
export const getAidValues = ({ aid }) => aid ? { aided: true, aidoffice: aid.office, aidnumber: aid.claimnumber, aiddirect: aid.direct, aidamount: aid.amount, aidfrom: aid.fromdate?.slice(0, 10) } : { aidoffice: 'caf' }

/** The rent of a dwelling has no VAT. */
export function getVatField (t) {
  return { key: 'vat', label: t('sci.vat.rate'), type: 'select', items: [20, 10, 5.5].map(value => ({ value, label: value + ' %' })), hint: t('sci.vat.rate_help') }
}

export function getLeaseValues ({ indextype, indexquarter, indexvalue, notices, receipts, businessname, businesssiren, furnished, flatcharges, paymentmonths, aided, aidoffice, aidnumber, aiddirect, aidamount, aidfrom, ...values }) {
  const isMobility = values.kind === 'mobility'
  return {
    ...values, ...(isRural(values) && paymentmonths && { paymentmonths }), furnished: isFree(values) && !!furnished, flatcharges: isMobility || !!flatcharges, ...(isMobility && { deposit: 0 }),
    ...(businessname && { business: { name: businessname, siren: (businesssiren || '').replace(/\s/g, '') } }), emails: { notices: !!notices, receipts: !!receipts },
    ...(indextype && !isMobility && { index: { type: indextype, quarter: indexquarter, value: indexvalue } }),
    ...(aided && { aid: { office: aidoffice, claimnumber: aidnumber || undefined, direct: !!aiddirect, amount: Number(aidamount) || 0, fromdate: (aiddirect && aidfrom) || undefined } })
  }
}

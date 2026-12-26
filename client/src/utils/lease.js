const FURNISHED = ['furnished', 'student', 'mobility']
const DURATIONS = { student: 9, mobility: 10 }

/** What the law allows for a property, with the most usual kind first. */
export function getLeaseKinds (type, regime) {
  if (type !== 'dwelling') {
    return type === 'commercial' ? ['commercial', 'other'] : ['other', 'commercial']
  }
  return regime === 'bic' ? ['furnished', 'empty', 'student', 'mobility', 'other'] : ['empty', ...FURNISHED, 'other']
}
export const isFurnished = ({ kind, furnished }) => FURNISHED.includes(kind) || (kind === 'other' && !!furnished)
/** These leases end by themselves. */
export const isLimited = ({ kind }) => kind in DURATIONS

/** Fields shared by the creation and the update of a lease. */
export function getLeaseFields (t, { indextype, businessname, kind, tenants = [] }, { type = 'dwelling', regime, invoiced = false } = {}) {
  const isDwelling = type === 'dwelling'
  const professional = !isDwelling || kind === 'other'
  const isMobility = kind === 'mobility'
  return [
    { key: 'kind', label: t('sci.kind.title'), type: 'select', required: true, items: getLeaseKinds(type, regime).map(value => ({ value, label: t('sci.kind.' + value) })), hint: kind && t('sci.kind.' + kind + '_help') },
    ...(kind === 'other' && (isDwelling || regime === 'bic') ? [{ key: 'furnished', label: t('sci.kind.is_furnished'), hint: isDwelling ? undefined : t('sci.kind.is_furnished_help'), type: 'checkbox' }] : []),
    {
      key: 'tenants',
      label: t('sci.tenants'),
      type: 'people',
      columns: [
        { key: 'firstname', label: t('sci.firstname'), required: true },
        { key: 'lastname', label: t('sci.lastname'), required: true },
        { key: 'email', label: t('user.email'), type: 'email' }
      ]
    },
    ...(professional || businessname ? [
      { key: 'businessname', label: t('sci.business'), hint: t('sci.business_help') },
      { key: 'businesssiren', label: t('sci.business_siren'), hint: t('sci.business_siren_help') }
    ] : []),
    { key: 'paymentday', label: t('sci.paymentday'), type: 'number', step: 1, min: 1, max: 28, required: true },
    ...(isMobility ? [] : [
      { key: 'deposit', label: t('sci.deposit'), type: 'money', hint: ['empty', 'furnished', 'student'].includes(kind) ? t('sci.kind.deposit_' + kind) : undefined },
      { key: 'flatcharges', label: t('sci.kind.flatcharges'), type: 'checkbox', hint: t('sci.kind.flatcharges_help') }
    ]),
    { key: 'renewaldate', label: t('sci.renewaldate'), type: 'date' },
    ...(isMobility ? [] : [{ key: 'indextype', label: t('sci.index'), type: 'select', items: ['IRL', 'ILC', 'ILAT'].map(value => ({ value, label: t('sci.index_' + value) })) }]),
    ...(indextype && !isMobility ? [
      { key: 'indexquarter', label: t('sci.index_quarter'), required: true, hint: t('sci.index_quarter_help') },
      { key: 'indexvalue', label: t('sci.index_value'), type: 'number', required: true, hint: t('sci.index_value_help') }
    ] : []),
    ...(tenants.some(({ email }) => email) ? [
      { key: 'notices', label: t('sci.emails.notices'), type: 'checkbox', hint: t('sci.emails.notices_help') },
      { key: 'receipts', label: t('sci.emails.receipts'), type: 'checkbox', hint: t('sci.emails.receipts_help') }
    ] : []),
    ...(invoiced ? [{ key: 'einvoice', label: t('einvoice.auto'), type: 'checkbox', hint: t('einvoice.auto_help') }] : []),
    { key: 'note', label: t('sci.note'), type: 'textarea' }
  ]
}

/** The rent of a dwelling has no VAT. */
export function getVatField (t) {
  return { key: 'vat', label: t('sci.vat.rate'), type: 'select', items: [20, 10, 5.5].map(value => ({ value, label: value + ' %' })), hint: t('sci.vat.rate_help') }
}

export function getLeaseValues ({ indextype, indexquarter, indexvalue, notices, receipts, businessname, businesssiren, furnished, flatcharges, ...values }) {
  const isMobility = values.kind === 'mobility'
  return {
    ...values, furnished: values.kind === 'other' && !!furnished, flatcharges: isMobility || !!flatcharges, ...(isMobility && { deposit: 0 }),
    ...(businessname && { business: { name: businessname, siren: (businesssiren || '').replace(/\s/g, '') } }), emails: { notices: !!notices, receipts: !!receipts },
    ...(indextype && !isMobility && { index: { type: indextype, quarter: indexquarter, value: indexvalue } })
  }
}

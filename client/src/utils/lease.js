/** Fields shared by the creation and the update of a lease. */
export function getLeaseFields (t, { indextype, businessname, tenants = [] }, professional = false, invoiced = false) {
  return [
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
    { key: 'deposit', label: t('sci.deposit'), type: 'money', hint: t('sci.deposit_help') },
    { key: 'renewaldate', label: t('sci.renewaldate'), type: 'date' },
    { key: 'indextype', label: t('sci.index'), type: 'select', items: ['IRL', 'ILC', 'ILAT'].map(value => ({ value, label: t('sci.index_' + value) })) },
    ...(indextype ? [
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

export function getIndexValues ({ indextype, indexquarter, indexvalue, notices, receipts, businessname, businesssiren, ...values }) {
  return { ...values, ...(businessname && { business: { name: businessname, siren: (businesssiren || '').replace(/\s/g, '') } }), emails: { notices: !!notices, receipts: !!receipts }, ...(indextype && { index: { type: indextype, quarter: indexquarter, value: indexvalue } }) }
}

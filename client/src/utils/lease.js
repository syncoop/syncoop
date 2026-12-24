/** Fields shared by the creation and the update of a lease. */
export function getLeaseFields (t, { indextype }) {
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
    { key: 'paymentday', label: t('sci.paymentday'), type: 'number', step: 1, min: 1, max: 28, required: true },
    { key: 'deposit', label: t('sci.deposit'), type: 'money', hint: t('sci.deposit_help') },
    { key: 'renewaldate', label: t('sci.renewaldate'), type: 'date' },
    { key: 'indextype', label: t('sci.index'), type: 'select', items: ['IRL', 'ILC', 'ILAT'].map(value => ({ value, label: t('sci.index_' + value) })) },
    ...(indextype ? [
      { key: 'indexquarter', label: t('sci.index_quarter'), required: true, hint: t('sci.index_quarter_help') },
      { key: 'indexvalue', label: t('sci.index_value'), type: 'number', required: true, hint: t('sci.index_value_help') }
    ] : []),
    { key: 'note', label: t('sci.note'), type: 'textarea' }
  ]
}

export function getIndexValues ({ indextype, indexquarter, indexvalue, ...values }) {
  return { ...values, ...(indextype && { index: { type: indextype, quarter: indexquarter, value: indexvalue } }) }
}

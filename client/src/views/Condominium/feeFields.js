export function feeFields (t, fixedAmounts = false) {
  const keys = ['number', 'name', 'siren', 'address']
  if (!fixedAmounts) keys.push('label', 'from', 'to')
  keys.push('duedate')
  if (!fixedAmounts) keys.push('amount', 'rate')
  return keys.map(key => ({
    key, label: t('einvoice.fee.' + key), required: true,
    type: ({ address: 'address', from: 'date', to: 'date', duedate: 'date', amount: 'money', rate: 'number' })[key] || 'text'
  }))
}

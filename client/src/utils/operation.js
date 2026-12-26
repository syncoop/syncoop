import { getTenantName } from '@/utils/sci'

const FIELDS = ['date', 'category', 'label', 'amount', 'property', 'key', 'lease', 'associate', 'loan', 'recoverable', 'interest', 'insurance', 'land', 'vat', 'document', 'note']
const TARGETS = ['management', 'insurance', 'repairs', 'utilities', 'property_tax', 'condo_provisions', 'other_income', 'bank_fees', 'acquisition_fees', 'other_expense', 'fees', 'platform_fees', 'services', 'furniture', 'seasonal_payout', 'seasonal_refund', 'tourist_tax']
const toItems = (list = []) => list.map(({ _id, label, name, tenants, business }) => ({ value: _id, label: label || name || getTenantName({ tenants, business }) }))

/** Fields of an operation of an SCI: they depend on its category. */
export function getOperationFields (t, { categories = [], properties, associates, leases, loans, keys = [], documents = [], vat: company }, { category, key }) {
  const { needs, recoverable, vat } = categories.find(item => item.key === category) || {}
  return [
    { key: 'category', label: t('sci.category.title'), type: 'select', required: true, items: categories.map(item => ({ value: item.key, label: (item.sign > 0 ? '+ ' : '− ') + t('sci.category.' + item.key) })) },
    { key: 'date', label: t('sci.date'), type: 'date', required: true },
    { key: 'label', label: t('sci.label'), required: true },
    { key: 'amount', label: t('sci.amount'), type: 'money', required: true },
    ...(vat && company ? [{ key: 'vat', label: t('sci.vat.included'), type: 'money', hint: t('sci.vat.included_help') }] : []),
    ...(needs ? [{ key: needs, label: t('sci.' + needs), type: 'select', required: true, items: toItems({ lease: leases, associate: associates, loan: loans, property: properties }[needs]) }] : []),
    ...(TARGETS.includes(category) && !key ? [{ key: 'property', label: t('sci.property'), type: 'select', items: toItems(properties), hint: t('sci.property_help') }] : []),
    ...(TARGETS.includes(category) && keys.length > 0 ? [{ key: 'key', label: t('sharekey.title'), type: 'select', items: toItems(keys) }] : []),
    ...(recoverable ? [{ key: 'recoverable', label: t('sci.recoverable'), type: 'money', hint: t('sci.recoverable_help') }] : []),
    ...(category === 'loan_payment' ? [{ key: 'interest', label: t('sci.interest'), type: 'money' }, { key: 'insurance', label: t('sci.schedule_insurance'), type: 'money' }] : []),
    ...(category === 'purchase' ? [{ key: 'land', label: t('sci.land'), type: 'money', hint: t('sci.land_help') }] : []),
    ...(documents.length > 0 ? [{ key: 'document', label: t('sci.document'), type: 'select', items: documents }] : []),
    { key: 'note', label: t('sci.note'), type: 'textarea' }
  ]
}

/** What the category does not use anymore is removed. */
export function getOperationValues (t, lists, values) {
  const used = getOperationFields(t, lists, values).map(({ key }) => key)
  return Object.fromEntries(FIELDS.map(key => [key, used.includes(key) ? values[key] ?? null : null]))
}

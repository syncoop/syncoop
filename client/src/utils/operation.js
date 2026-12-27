import { getKeyLabel } from '@/utils/place'
import { getTenantName } from '@/utils/sci'

const FIELDS = ['date', 'category', 'label', 'amount', 'property', 'key', 'lease', 'associate', 'paidby', 'loan', 'recoverable', 'interest', 'insurance', 'land', 'vat', 'document', 'note']
const TARGETS = ['management', 'insurance', 'repairs', 'utilities', 'property_tax', 'condo_provisions', 'other_income', 'bank_fees', 'acquisition_fees', 'other_expense', 'fees', 'platform_fees', 'services', 'furniture', 'seasonal_payout', 'seasonal_refund', 'tourist_tax']
const toItems = (list = []) => list.map(({ _id, label, name, tenants, business }) => ({ value: _id, label: label || name || getTenantName({ tenants, business }) }))

/** Fields of an operation of an SCI: they depend on its category. */
export function getOperationFields (t, { categories = [], properties, associates, leases, loans, keys = [], documents = [], vat: company, personal = false }, { category, key }) {
  const { needs, optional, recoverable, vat } = categories.find(item => item.key === category) || {}
  const isProperty = needs === 'property'
  return [
    { key: 'category', label: t('sci.category.title'), type: 'select', required: true, items: categories.map(item => ({ value: item.key, label: (item.sign > 0 ? '+ ' : '− ') + t('sci.category.' + item.key) })) },
    { key: 'date', label: t('sci.date'), type: 'date', required: true },
    { key: 'label', label: t('sci.label'), required: true },
    { key: 'amount', label: t('sci.amount'), type: 'money', required: true },
    ...(vat && company ? [{ key: 'vat', label: t('sci.vat.included'), type: 'money', hint: t('sci.vat.included_help') }] : []),
    ...(needs && !(isProperty && key) ? [{ key: needs, label: t('sci.' + needs), type: 'select', required: true, items: toItems({ lease: leases, associate: associates, loan: loans, property: properties }[needs]) }] : []),
    ...(TARGETS.includes(category) && !key ? [{ key: 'property', label: t('sci.property'), type: 'select', items: toItems(properties), hint: t('sci.property_help') }] : []),
    ...((TARGETS.includes(category) || isProperty) && keys.length > 0 ? [{ key: 'key', label: t('sharekey.title'), type: 'select', items: keys.map(item => ({ value: item._id, label: getKeyLabel(t, item) })) }] : []),
    ...(recoverable ? [{ key: 'recoverable', label: t('sci.recoverable'), type: 'money', hint: t('sci.recoverable_help') }] : []),
    ...(category === 'loan_payment' ? [{ key: 'interest', label: t('sci.interest'), type: 'money' }, { key: 'insurance', label: t('sci.schedule_insurance'), type: 'money' }] : []),
    ...(category === 'purchase' ? [{ key: 'land', label: t('sci.land'), type: 'money', hint: t('sci.land_help') }] : []),
    ...(optional === 'associate' && associates.length > 1 ? [{ key: 'associate', label: t('sci.associate'), type: 'select', items: toItems(associates), hint: t('sci.owner_choice_help') }] : []),
    ...(personal && associates.length > 0 ? [{ key: 'paidby', label: t('sci.paidby'), type: 'select', items: toItems(associates), hint: t('sci.paidby_help') }] : []),
    ...(documents.length > 0 ? [{ key: 'document', label: t('sci.document'), type: 'select', items: documents }] : []),
    { key: 'note', label: t('sci.note'), type: 'textarea' }
  ]
}

/** What the category does not use anymore is removed. */
export function getOperationValues (t, lists, values) {
  const used = getOperationFields(t, lists, values).map(({ key }) => key)
  return Object.fromEntries(FIELDS.map(key => [key, used.includes(key) ? values[key] ?? null : null]))
}

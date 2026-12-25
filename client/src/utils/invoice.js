import { formatAmount, formatDate } from '@/plugins/format'

export const INVOICE_FILES = '.pdf,.jpg,.jpeg,.png'

/** Where the document goes, when it leaves the server. */
export function getReaderHelp (t, external) {
  if (!external) {
    return t('invoice.help')
  }
  return external.left > 0 ? t('invoice.external', external) : t('invoice.external_limit', external)
}

export function describeDuplicates (t, duplicates) {
  return duplicates.map(({ type, label, date, amount }) => t('invoice.duplicate', { type: t('invoice.types.' + type), label, date: formatDate(date), amount: formatAmount(amount) + ' €' }))
}

/** What was read, and what to check: { warnings, texts } */
export function describeReading (t, { source, notice, fields, missing, duplicates }) {
  return {
    warnings: [
      ...describeDuplicates(t, duplicates),
      ...(fields.credit ? [t('invoice.credit')] : []),
      ...(fields.currency ? [t('invoice.currency', { currency: fields.currency })] : []),
      ...(missing.length > 0 ? [t('invoice.missing', { fields: missing.map(key => t('invoice.fields.' + key)).join(', ') })] : [])
    ],
    texts: [
      ...(notice ? [t('invoice.notices.' + notice)] : []),
      t('invoice.sources.' + source),
      ...(fields.duedate ? [t('invoice.duedate', { date: formatDate(fields.duedate) })] : []),
      ...(fields.iban ? [t('invoice.iban', { iban: fields.iban.replace(/(.{4})(?=.)/g, '$1 ') })] : [])
    ]
  }
}

/** Kept with the expense or the operation, to recognise the same invoice later. */
export const getInvoiceSource = ({ supplier, siren, number, date }) => ({ supplier, siren, number, date })
export const getInvoiceLabel = ({ supplier, number }) => [supplier, number].filter(Boolean).join(' - ').slice(0, 200)

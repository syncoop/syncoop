import { useLangStore } from '@/store/lang'

import { useI18n } from 'vue-i18n'

export function officeSections ({ agency, types, owner, full, agent }) {
  const sections = []
  if (!agency || agency.activities.includes('syndic')) {
    sections.push('overview', ...types)
    if (full) sections.push('fees')
  }
  const commercial = agency?.activities.some(a => a !== 'syndic')
  if (agency) sections.push(commercial ? 'commercial' : 'workspace')
  if (commercial && !agent && agency.activities.includes('management')) sections.push('management')
  if (agency && !agent) sections.push('inbox')
  if (owner && agency) sections.push('site')
  if (owner) sections.push(commercial ? 'team' : 'portfolio')
  return sections
}

export function useOfficeText () {
  const lang = useLangStore()
  const tr = (fr, en) => lang.language === 'fr' ? fr : en
  const { t } = useI18n()
  const label = key => t('office.' + key)
  const euro = value => new Intl.NumberFormat(lang.language, { style: 'currency', currency: 'EUR' }).format(value)
  const when = date => date ? new Date(date).toLocaleDateString(lang.language, { timeZone: 'UTC' }) : ''
  return { tr, label, euro, when }
}

export const today = () => new Date().toISOString().slice(0, 10)
export const options = (keys, t) => keys.map(value => ({ value, title: t(value) }))
export const clean = data => Object.fromEntries(Object.entries(data).filter(([, value]) => value != null && value !== ''))
export function csv (rows) {
  const cell = v => '"' + String(v ?? '').replace(/^(\s*[=+@-])/, "'$1").replaceAll('"', '""') + '"'
  downloadFile(new Blob(['\uFEFF' + rows.map(row => row.map(cell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), 'syncoop.csv')
}
export function downloadFile (blob, name) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

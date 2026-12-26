import i18n from './i18n'

/**
 * The language of the application, with the regional format of the browser when it uses the same one (such as en-GB).
 */
function getLocale () {
  const language = i18n.global.locale.value
  return (navigator.languages || []).find(locale => locale.split('-')[0] === language) || language
}

export function formatDate (value) {
  return new Date(value).toLocaleDateString(getLocale())
}

export function formatDateTime (value) {
  return new Date(value).toLocaleString(getLocale())
}

export function formatAmount (value) {
  // Adding zero avoids to display -0
  const amount = Math.round((Number(value) || 0) * 100) / 100 + 0
  return amount.toLocaleString(getLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function formatPercent (value) {
  return (Number(value) || 0).toLocaleString(getLocale(), { style: 'percent', maximumFractionDigits: 1 })
}

export default {
  install (app) {
    app.config.globalProperties.$date = formatDate
    app.config.globalProperties.$datetime = formatDateTime
  }
}

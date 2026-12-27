const ACCENTS = /[\u0300-\u036f]/g

const simplify = text => String(text).normalize('NFD').replace(ACCENTS, '').toLowerCase()

/** Every word of the search is somewhere in the texts, without accent nor capital. An amount can be typed with a comma. */
export function matches (texts, search) {
  const text = texts.filter(value => value !== undefined && value !== null).map(value => simplify(typeof value === 'number' ? value + ' ' + value.toFixed(2) : value)).join(' ')
  return simplify(search || '').split(/\s+/).every(word => text.includes(word) || (/^\d+,\d+$/.test(word) && text.includes(word.replace(',', '.'))))
}

/** Years of the dates, the last one first. */
export function getYears (dates) {
  return [...new Set(dates.filter(Boolean).map(date => new Date(date).getFullYear()))].sort((a, b) => b - a)
}

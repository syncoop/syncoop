/** The days are texts such as 2026-12-31: they have no time zone, and are compared directly. */
const read = day => new Date(day + 'T00:00:00Z')

export function moveDay (day, days) {
  const date = read(day)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

const getMonday = day => moveDay(day, -((read(day).getUTCDay() + 6) % 7))

/** The next or the previous period: a week, or the same day of another month when it exists. */
export function movePeriod (day, view, count) {
  if (view === 'week') {
    return moveDay(day, 7 * count)
  }
  const date = read(day.slice(0, 7) + '-01')
  date.setUTCMonth(date.getUTCMonth() + count + 1, 0)
  return date.toISOString().slice(0, 8) + String(Math.min(date.getUTCDate(), Number(day.slice(8)))).padStart(2, '0')
}

/** Weeks to show, from Monday, as lists of seven days. */
export function getWeeks (day, view) {
  const first = getMonday(view === 'week' ? day : day.slice(0, 7) + '-01')
  const last = view === 'week' ? first : movePeriod(day, 'month', 1).slice(0, 7) + '-01'
  const weeks = []
  for (let start = first; start === first || start < last; start = moveDay(start, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, index) => moveDay(start, index)))
  }
  return weeks
}

/** First and last days of the period itself. */
export function getPeriod (day, view) {
  const first = view === 'week' ? getMonday(day) : day.slice(0, 7) + '-01'
  return { from: first, until: view === 'week' ? moveDay(first, 6) : moveDay(movePeriod(day, 'month', 1).slice(0, 7) + '-01', -1) }
}

/**
 * Place of each item ({ from, until }) in a week: its first column, its width and its line. An item keeps the same line for all its days, and the
 * lines from `limit` are hidden: `more` counts them for each day.
 */
export function placeItems (items, days, limit = Infinity) {
  const lines = []
  const bars = []
  const more = days.map(() => 0)
  const shown = items.filter(({ from, until }) => from <= days[6] && until >= days[0])
    .sort((a, b) => a.from.localeCompare(b.from) || b.until.localeCompare(a.until) || (a.time || '').localeCompare(b.time || ''))
  for (const item of shown) {
    const start = Math.max(0, days.indexOf(item.from))
    const end = item.until > days[6] ? 6 : days.indexOf(item.until)
    let line = lines.findIndex(last => last < start)
    if (line === -1) {
      line = lines.length
    }
    lines[line] = end
    if (line < limit) {
      bars.push({ item, line, column: start + 1, width: end - start + 1, before: item.from < days[0], after: item.until > days[6] })
    } else {
      for (let index = start; index <= end; index++) {
        more[index]++
      }
    }
  }
  return { bars, more, lines: Math.min(lines.length, limit) }
}

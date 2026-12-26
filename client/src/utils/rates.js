/** A half-year such as `2027-1`, as it is read: 1/2027. */
export const formatHalfYear = half => half.split('-').reverse().join('/')

/** The half-years between two days, such as `2027-1`: each one has its legal interest rate. */
export function getHalfYears (from, to) {
  if (!from || !to) {
    return []
  }
  const getIndex = day => Number(day.slice(0, 4)) * 2 + (Number(day.slice(5, 7)) > 6 ? 1 : 0)
  // The last day is not counted
  const last = new Date(new Date(to).getTime() - 86400000).toISOString().slice(0, 10)
  return Array.from({ length: Math.max(0, getIndex(last) - getIndex(from) + 1) }, (_, index) => getIndex(from) + index).map(index => Math.floor(index / 2) + '-' + (index % 2 + 1))
}

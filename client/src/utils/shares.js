const isDefined = value => Number(value) > 0

export function getSum (rows) {
  return rows.reduce((sum, row) => sum + (Number(row.fraction) || 0), 0)
}

/**
 * The shares are usually expressed out of 1000 or 10000: use the first one with some space left.
 */
export function getDefaultTotal (rows) {
  const sum = getSum(rows)
  const complete = rows.every(row => isDefined(row.fraction))
  if (complete) {
    return sum
  }
  return [1000, 10000, 100000].find(total => total - sum >= rows.length) || sum * 10
}

/**
 * Divide what remains of the total between the estates without share, by area when they are all known and equally otherwise.
 * Returns the suggested integers by row index, whose sum is exactly the remaining part.
 */
export function suggestShares (rows, total) {
  const missing = rows.map((row, index) => ({ row, index })).filter(({ row }) => !isDefined(row.fraction))
  const remaining = Math.round(Number(total) - getSum(rows))
  if (missing.length === 0 || !(remaining >= missing.length)) {
    return {}
  }

  const byArea = missing.every(({ row }) => isDefined(row.area))
  const weights = missing.map(({ row }) => byArea ? Number(row.area) : 1)
  const weightsum = weights.reduce((a, b) => a + b, 0)
  const parts = missing.map(({ index }, i) => {
    const exact = remaining * weights[i] / weightsum
    return { index, value: Math.floor(exact), rest: exact - Math.floor(exact) }
  })
  // The units lost by rounding go to the largest remainders
  const left = remaining - parts.reduce((sum, part) => sum + part.value, 0)
  const byRest = [...parts].sort((a, b) => b.rest - a.rest || a.index - b.index)
  for (let i = 0; i < left; ++i) {
    byRest[i % byRest.length].value++
  }
  // Everyone has at least one share, given by the largest one
  parts.filter(part => part.value === 0).forEach(part => {
    parts.reduce((a, b) => b.value > a.value ? b : a).value--
    part.value = 1
  })
  return Object.fromEntries(parts.map(({ index, value }) => [index, value]))
}

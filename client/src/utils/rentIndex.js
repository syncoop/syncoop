function getValues (series, type, postalcode = '') {
  let region
  if (type === 'IRL') {
    if (/^20/.test(postalcode)) region = 'corsica'
    if (/^97/.test(postalcode)) region = 'overseas'
  }
  return series.find(item => item.type === type && item.region === region)?.values || {}
}

/** One lazy request per dialog. Keep manual entries when the response arrives. */
export function createIndexUpdater (load, getProperty, today) {
  let request
  let previous = {}
  return async values => {
    const { indextype: type, startdate, property, indexquarter: quarter } = values
    if (!type || type === 'INF') {
      if (previous.type !== type && previous.type) {
        values.indexquarter = values.indexvalue = undefined
      }
      previous = { type }
      return
    }
    const reset = previous.type !== type || previous.property !== property || previous.startdate !== startdate
    if (!reset && quarter === previous.quarter) return
    if (reset) values.indexquarter = undefined
    values.indexvalue = undefined
    const pending = { type, property, startdate, quarter: values.indexquarter }
    previous = pending
    request ||= load().catch(() => ({ series: [], buildings: [] }))
    const { series, buildings } = await request
    if (previous !== pending || values.indexvalue != null) return
    const lot = getProperty(values)
    const building = buildings.find(item => item._id === lot?.building)
    const indexes = getValues(series, type, lot?.address?.postalcode || building?.address?.postalcode)
    if (reset) {
      const date = startdate && startdate < today ? startdate : today
      const year = Number(date.slice(0, 4))
      const trimester = Math.ceil(Number(date.slice(5, 7)) / 3)
      const last = trimester === 1 ? (year - 1) + '-T4' : year + '-T' + (trimester - 1)
      values.indexquarter = Object.keys(indexes).filter(key => key <= last).sort().at(-1) || last
      previous.quarter = values.indexquarter
    }
    if (Object.hasOwn(indexes, values.indexquarter)) values.indexvalue = indexes[values.indexquarter]
  }
}

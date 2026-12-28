export function references (store) {
  if (store.isOwner) return []
  return store.isSCI ? ['articles_of_association', 'kbis', 'shareholders_agreement', 'amendment'] : ['condominium_rules', 'division_statement', 'amendment']
}

export function tagsOf (doc) {
  return doc.tags ?? (doc.category === 'condominium_rules' ? ['condominium_rules'] : [])
}

export function tagOptions (store, documents, translate) {
  const system = [...references(store), 'lease', 'inventory', 'insurance', 'invoice', 'bank_statement', 'receipt', 'minutes', 'convocation', 'attendance_sheet']
  return [...new Set([...system, ...documents.flatMap(tagsOf)])].map(value => ({
    value, title: system.includes(value) ? translate('docs.tags_list.' + value) : value
  }))
}

// Keep amendments together. A future version must not replace today's document.
export function versions (documents, tag, today) {
  const date = doc => doc.effective || doc.created.slice(0, 10)
  const files = documents.filter(doc => tagsOf(doc).includes(tag))
    .sort((a, b) => date(b).localeCompare(date(a)) || b.created.localeCompare(a.created))
  const current = tag === 'amendment' ? undefined : files.find(doc => date(doc) <= today)
  return { tag, files, current }
}

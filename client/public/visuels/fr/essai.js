const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })
for (const section of document.querySelectorAll('section')) {
  const [amount, portion] = section.querySelectorAll('input')
  const result = section.querySelector('output')
  const update = () => {
    const a = Math.round(amount.valueAsNumber * 100)
    const b = portion.valueAsNumber
    const total = section.id === 'location' ? a - Math.round(b * 100) : Math.round(a * b / Number(portion.max))
    result.textContent = amount.validity.valid && portion.validity.valid && Number.isSafeInteger(total) && total >= 0
      ? euros.format(total / 100) : 'Vérifiez les valeurs saisies'
  }
  section.addEventListener('input', update)
  update()
}

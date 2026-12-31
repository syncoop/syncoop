<template>
  <v-container style="max-width: 1080px" class="py-8">
    <h1 class="text-headline-large mb-4">{{ $t('plan.pricing') }}</h1>
    <v-alert v-if="unavailable || failed" type="warning" class="mb-4">
      {{ tr('Estimation indisponible.', 'Estimate unavailable.') }}
      <v-btn variant="text" @click="load">{{ tr('Réessayer', 'Retry') }}</v-btn>
    </v-alert>
    <v-progress-linear v-if="!catalog && !unavailable" indeterminate />
    <template v-if="catalog?.enabled">
      <h2 class="text-headline-small mb-2">{{ tr('Syncoop hébergé · SaaS', 'Hosted Syncoop · SaaS') }}</h2>
      <p class="mb-4">{{ tr('Prix mensuels HT par organisation, facturés en une fois pour', 'Monthly prices per organisation excluding VAT, billed upfront for') }} {{ catalog.months }} {{ tr('mois', 'months') }}.</p>
      <v-alert v-if="catalog.checkout === false" type="info" variant="tonal" class="mb-4">{{ $t('error.codes.plan_checkout') }}</v-alert>
      <table class="comparison mb-4" :style="{ '--columns': catalog.offers.length + 1 }">
        <thead>
          <tr>
            <th scope="col">{{ tr('Offres hébergées', 'Hosted plans') }}</th>
            <th scope="col">{{ tr('Gratuit', 'Free') }}</th>
            <th v-for="item in catalog.offers" :key="item.level" scope="col">{{ item.name }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in comparison" :key="row.label">
            <th scope="row">{{ row.label }}</th>
            <td v-for="(value, index) in row.values" :key="index">{{ value }}</td>
          </tr>
        </tbody>
      </table>
      <p v-if="catalog.freeUnits != null" class="mb-3">{{ tr('Les lots et biens sont cumulés sur toutes vos structures. Un bien lié à un lot déjà compté ne compte qu’une fois.', 'Lots and properties are pooled across all entities. A property linked to a counted lot counts only once.') }}</p>
      <h2 class="text-headline-small mt-7 mb-3">{{ tr('Simuler mon tarif', 'Estimate my price') }}</h2>
      <div v-if="catalog.offers.length > 1" class="d-flex flex-wrap ga-2 mb-5">
        <v-btn v-for="item in catalog.offers" :key="item.level" :aria-pressed="offer === item" :data-plan="item.level"
          color="primary" :variant="offer === item ? 'flat' : 'outlined'" @click="level = item.level">{{ item.name }}</v-btn>
      </div>
      <v-row>
        <v-col cols="12" md="7">
          <template v-if="pro">
            <h2 class="text-title-large">{{ tr('Vos activités', 'Your activities') }}</h2>
            <v-checkbox v-for="key in activities" :key="key" v-model="selected" :value="key" color="primary" hide-details density="compact"
              :label="unit(key) + (rates[key] ? ' · ' + money(rates[key]) : '')" />
            <p v-if="!selected.length" class="text-error">{{ tr('Sélectionnez une activité.', 'Select an activity.') }}</p>
          </template>
          <h2 v-if="fields.length" class="text-title-large mb-3" :class="{ 'mt-5': pro }">{{ pro || offer.units ? tr('Votre portefeuille', 'Your portfolio') : tr('Votre structure', 'Your entity') }}</h2>
          <v-text-field v-for="key in fields" :key="key" v-model.number="counts[key]" type="number" min="0" max="1000000" step="1"
            :label="unit(key)" :suffix="money(rates[key])" :rules="[valid]" variant="outlined" density="comfortable" />
          <div v-if="offer.units" class="text-body-small">
            <p>{{ tr('Saisissez les quantités totales, y compris celles du forfait. Les tarifs affichés sont les prix HT par unité supplémentaire sur toute la période.', 'Enter totals including the allowance. Displayed prices exclude VAT and apply to additional units for the full period.') }}</p>
            <p v-if="!catalog.includeAnnexes">{{ tr('Ne comptez pas les caves, stationnements, greniers et jardins.', 'Exclude cellars, parking spaces, attics and gardens.') }}</p>
            <p v-if="pro">{{ tr('Les unités les plus chères sont déduites en premier. Les collaborateurs sont facturés séparément.', 'The most expensive units are deducted first. Collaborators are billed separately.') }}</p>
          </div>
          <p v-else-if="pro" class="text-body-small">{{ tr('Montants unitaires HT pour la période. Comptez les structures non archivées, chaque bien sous mandat de gestion actif une fois, et les gestionnaires et comptables hors propriétaire.', 'Unit prices exclude VAT for the period. Count unarchived entities, each property under an active management mandate once, and managers and accountants excluding the owner.') }}</p>
          <p v-else>{{ tr('Le tarif Premium couvre une seule structure. Les montants unitaires sont hors taxes pour toute la période.', 'Premium covers a single entity. Unit prices exclude VAT for the full period.') }}</p>
        </v-col>
        <v-col cols="12" md="5">
          <v-card variant="tonal" color="primary" class="pa-5" aria-live="polite">
            <h2 class="text-title-large mb-4">{{ offer.name }} · {{ catalog.months }} {{ tr('mois', 'months') }}</h2>
            <div class="d-flex justify-space-between"><span>{{ tr('Forfait', 'Base fee') }}</span><strong>{{ money(offer.price) }}</strong></div>
            <template v-if="quote">
              <p v-if="quote.units" class="my-2">{{ $t('plan.usage', { count: quote.units.lot + quote.units.rental, included: quote.units.included }) }}</p>
              <p v-if="quote.units && !pro && quote.units.lot + quote.units.rental <= catalog.freeUnits" class="my-2">{{ tr('Ce portefeuille est aussi éligible à l’offre gratuite.', 'This portfolio also qualifies for the free tier.') }}</p>
              <div v-for="line in lines" :key="line.key" class="d-flex justify-space-between ga-3 my-2">
                <span>{{ unit(line.key) }} × {{ line.count }}</span><span>{{ money(line.unit * line.count) }}</span>
              </div>
              <v-divider class="my-4" />
              <div class="d-flex justify-space-between"><span>{{ tr('Total HT', 'Excluding VAT') }}</span>{{ money(quote.price) }}</div>
              <div class="d-flex justify-space-between"><span>{{ tr('TVA', 'VAT') }} ({{ quote.rate }} %)</span>{{ money(quote.vat) }}</div>
              <p class="text-headline-medium mt-3">{{ money(quote.total) }} {{ tr('TTC', 'incl. VAT') }}</p>
              <p v-if="catalog.months > 1" class="mb-3">{{ tr('Soit', 'Equivalent to') }} {{ money(quote.total / catalog.months) }} {{ tr('TTC par mois. La période entière est facturée en une fois.', 'incl. VAT per month. The full period is billed at once.') }}</p>
              <p v-if="quote.letters">{{ $t('plan.letters', { count: quote.letters }) }}</p>
              <p v-if="quote.signatures">{{ $t('plan.signatures', { count: quote.signatures }) }}</p>
            </template>
            <p v-if="offer.trialDays" class="mt-4">{{ tr('Essai de', 'Trial of') }} {{ offer.trialDays }} {{ tr('jours à la création de l’organisation, sans prélèvement automatique.', 'days for new organisations, without automatic payment.') }}</p>
            <p class="my-4">{{ tr('Estimation indicative. Le tarif est recalculé à la commande selon votre portefeuille réel.', 'Estimate only. Your actual portfolio determines the price when ordering.') }}</p>
            <v-btn color="primary" to="/register">{{ $t('home.action_button') }}</v-btn>
          </v-card>
        </v-col>
      </v-row>
    </template>
    <v-sheet v-if="catalog" class="pa-5 mt-7" rounded="lg" border>
      <h2 class="text-title-large mb-2">{{ tr('Auto-hébergement · Gratuit', 'Self-hosting · Free') }}</h2>
      <p>{{ tr('Sur votre serveur, toutes les fonctionnalités Syncoop, y compris Premium et Pro, sont gratuites, sans abonnement ni limite de durée.', 'On your server, all Syncoop features, including Premium and Pro, are free with no subscription or time limit.') }}</p>
      <p class="mt-2 text-body-small">{{ tr('Vous gérez l’hébergement et les sauvegardes. Les prestataires externes peuvent facturer leurs services, notamment les envois postaux et les signatures électroniques.', 'You manage hosting and backups. External providers may charge for services such as postal delivery and electronic signatures.') }}</p>
    </v-sheet>
    <v-btn class="mt-5" variant="text" to="/">{{ tr('Accueil', 'Home') }}</v-btn>
  </v-container>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { estimate, usePricing } from '@/services/pricing'

const { t, locale } = useI18n()
const tr = (fr, en) => locale.value.startsWith('fr') ? fr : en
const unit = key => key === 'rental' && offer.value.units ? t('plan.properties') : t('plan.units.' + key)
const money = value => new Intl.NumberFormat(locale.value, { style: 'currency', currency: 'EUR' }).format(value)
const activities = ['syndic', 'management', 'letting']
const selected = ref(['syndic'])
const counts = reactive({ entities: 1, people: 0, lot: 0, rental: 0, collaborator: 0 })
const { catalog, unavailable, load } = usePricing()
const level = ref('premium')
const offer = computed(() => catalog.value?.offers?.find(item => item.level === level.value) || catalog.value?.offers?.[0])
const pro = computed(() => offer.value?.level === 'pro')
const quote = ref()
const failed = ref(false)
const planRates = item => ({ entities: item.entity, people: item.person, ...item.extras, ...item.units })
const rates = computed(() => planRates(offer.value))
const comparison = computed(() => {
  const { offers, months, freeUnits, bank, includedLetters, includedSignatures, lettersPerPerson, signaturesPerEntity } = catalog.value
  const rows = []
  const row = (label, free, paid) => rows.push({ label, values: [free, ...offers.map(paid)] })
  const monthly = amount => money(amount / months)
  const yes = tr('Inclus', 'Included')
  const owners = tr('Propriétaires, SCI et syndics bénévoles', 'Owners, property companies and volunteer managers')
  const hasPro = offers.some(item => item.level === 'pro')
  row(tr('Forfait mensuel HT', 'Monthly base excl. VAT'), money(0), item => monthly(item.price))
  row(tr('Pour qui ?', 'Best for'), owners, item => item.level === 'pro' ? tr('Agences et syndics professionnels', 'Agencies and professional managers') : owners)
  if (freeUnits != null) {
    row(tr('Lots ou biens inclus', 'Included lots or properties'), freeUnits, item => item.units.included)
  } else {
    row(tr('Périmètre', 'Coverage'), '—', item => item.level === 'pro' ? tr('Organisation', 'Organisation') : tr('Une structure', 'One entity'))
  }
  const labels = {
    lot: tr('Par lot supplémentaire', 'Per extra lot'),
    rental: tr('Par bien supplémentaire', 'Per extra property'),
    collaborator: tr('Par collaborateur', 'Per staff member'),
    people: tr('Par personne', 'Per person'),
    entities: tr('Par structure', 'Per entity')
  }
  for (const key of [...Object.keys(counts), ...activities]) {
    const price = item => planRates(item)[key]
    if (!offers.some(item => price(item) > 0)) continue
    const label = freeUnits == null && ['lot', 'rental'].includes(key) ? unit(key) : labels[key] || unit(key)
    row(label, '—', item => price(item) ? monthly(price(item)) : item.units?.[key] === 0 ? yes : '—')
  }
  row(tr('Comptabilité, votes et exports', 'Accounting, votes and exports'), yes, () => yes)
  row(tr('Courrier avec votre propre compte', 'Mail with your own provider'), yes, () => yes)
  if (bank) row(t('plan.bank'), '—', () => yes)
  if (includedLetters || lettersPerPerson) row(tr('Recommandés inclus par période', 'Registered letters per period'), '—',
    () => includedLetters || lettersPerPerson.toLocaleString(locale.value) + tr(' par personne (arrondi supérieur)', ' per person (rounded up)'))
  if (includedSignatures || signaturesPerEntity) row(tr('Signatures incluses par période', 'Signatures per period'), '—',
    () => includedSignatures || signaturesPerEntity + tr(' par structure', ' per entity'))
  if (hasPro) row(tr('Mandats, honoraires, équipe et portail des mandants', 'Mandates, fees, staff and client portal'), '—', item => item.level === 'pro' ? yes : '—')
  if (offers.some(item => item.trialDays)) row(tr('Essai gratuit', 'Free trial'), '—', item => item.trialDays ? item.trialDays + tr(' jours', ' days') : '—')
  return rows
})
const fields = computed(() => Object.keys(counts).filter(key => offer.value.units && ['lot', 'rental'].includes(key) ? true : rates.value[key] > 0 && (key !== 'rental' || selected.value.includes('management'))))
const valid = n => (Number.isInteger(n) && n >= 0 && n <= 1000000) || tr('Nombre entier de 0 à 1 000 000', 'Whole number from 0 to 1,000,000')
const lines = computed(() => [
  ...['entities', 'people'].map(key => ({ key, count: quote.value[key], unit: rates.value[key] })),
  ...(quote.value.extras || [])
].filter(line => line.unit && line.count))
watch([offer, selected, counts], (_, previous, cleanup) => {
  quote.value = null
  if (!offer.value || (pro.value && !selected.value.length) || fields.value.some(key => valid(counts[key]) !== true)) return
  const body = Object.fromEntries(fields.value.map(key => [key, counts[key]]))
  const controller = new AbortController()
  const timer = setTimeout(async () => {
    try {
      const result = await estimate({ ...body, level: offer.value.level, ...(pro.value && { activities: selected.value }) }, controller.signal)
      if (!controller.signal.aborted) {
        quote.value = result.data
        failed.value = false
      }
    } catch { if (!controller.signal.aborted) failed.value = true }
  }, 200)
  cleanup(() => {
    clearTimeout(timer)
    controller.abort()
  })
}, { deep: true, immediate: true })
</script>

<style scoped>
.comparison {
  width: 100%;
  table-layout: fixed;
  border-spacing: 0;
  overflow-wrap: anywhere;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 12px;
  overflow: hidden;
}
.comparison :is(th, td) { padding: 12px; text-align: center; }
.comparison th:first-child { text-align: left; width: 30%; }
.comparison thead { background: rgb(var(--v-theme-primary)); color: rgb(var(--v-theme-on-primary)); }
.comparison tbody tr:nth-child(odd) { background: rgba(var(--v-theme-primary), .05); }
.comparison tbody tr:first-child td { font-size: 1.25rem; font-weight: 700; color: rgb(var(--v-theme-primary)); }
@media (max-width: 760px) {
  .comparison { font-size: .82rem; display: block; overflow: visible; }
  .comparison :is(thead, tbody) { display: block; }
  .comparison tr { display: grid; grid-template-columns: repeat(var(--columns), minmax(0, 1fr)); }
  .comparison :is(th, td) { padding: 8px 4px; }
  .comparison thead th:first-child { display: none; }
  .comparison tbody th:first-child { grid-column: 1 / -1; width: 100%; text-align: center; padding-bottom: 0; }
  .comparison tbody tr:first-child td { font-size: 1rem; }
}
</style>

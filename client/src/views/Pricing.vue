<template>
  <v-container style="max-width: 1080px" class="py-8">
    <h1 class="text-headline-large mb-3">{{ $t('plan.pricing') }}</h1>
    <v-alert v-if="failed" type="warning" class="mb-4">
      {{ tr('Estimation indisponible.', 'Estimate unavailable.') }}
      <v-btn variant="text" @click="load">{{ tr('Réessayer', 'Retry') }}</v-btn>
    </v-alert>
    <v-progress-linear v-if="!offer && !failed" indeterminate />
    <p v-else-if="offer && !offer.enabled">{{ tr('Ce site ne propose pas actuellement d’abonnement Pro.', 'This site currently offers no Pro subscription.') }}</p>
    <template v-else-if="offer">
      <p class="mb-5">{{ $t('plan.pro_covers') }}</p>
      <v-row>
        <v-col cols="12" md="7">
          <h2 class="text-title-large">{{ tr('Vos activités', 'Your activities') }}</h2>
          <v-checkbox v-for="key in activities" :key="key" v-model="selected" :value="key" color="primary" hide-details density="compact"
            :label="unit(key) + (rates[key] ? ' · ' + money(rates[key]) : '')" />
          <p v-if="!selected.length" class="text-error">{{ tr('Sélectionnez une activité.', 'Select an activity.') }}</p>
          <h2 v-if="fields.length" class="text-title-large mt-5 mb-3">{{ tr('Votre portefeuille', 'Your portfolio') }}</h2>
          <v-text-field v-for="key in fields" :key="key" v-model.number="counts[key]" type="number" min="0" max="1000000" step="1"
            :label="unit(key)" :suffix="'× ' + money(rates[key])" :rules="[valid]" variant="outlined" density="comfortable" />
          <p class="text-body-small">{{ tr('Montants unitaires HT pour la période. Comptez les structures non archivées, chaque bien sous mandat de gestion actif une fois, et les gestionnaires et comptables hors propriétaire.', 'Unit prices exclude VAT for the period. Count unarchived entities, each property under an active management mandate once, and managers and accountants excluding the owner.') }}</p>
        </v-col>
        <v-col cols="12" md="5">
          <v-card variant="tonal" color="primary" class="pa-5" aria-live="polite">
            <h2 class="text-title-large mb-4">{{ offer.name }} · {{ offer.months }} {{ tr('mois', 'months') }}</h2>
            <div class="d-flex justify-space-between"><span>{{ tr('Forfait', 'Base fee') }}</span><strong>{{ money(offer.price) }}</strong></div>
            <template v-if="quote">
              <div v-for="line in lines" :key="line.key" class="d-flex justify-space-between ga-3 my-2">
                <span>{{ unit(line.key) }} × {{ line.count }}</span><span>{{ money(line.unit * line.count) }}</span>
              </div>
              <v-divider class="my-4" />
              <div class="d-flex justify-space-between"><span>{{ tr('Total HT', 'Excluding VAT') }}</span>{{ money(quote.price) }}</div>
              <div class="d-flex justify-space-between"><span>{{ tr('TVA', 'VAT') }} ({{ quote.rate }} %)</span>{{ money(quote.vat) }}</div>
              <p class="text-headline-medium mt-3">{{ money(quote.total) }} {{ tr('TTC', 'incl. VAT') }}</p>
              <p v-if="quote.letters">{{ $t('plan.letters', { count: quote.letters }) }}</p>
              <p v-if="quote.signatures">{{ $t('plan.signatures', { count: quote.signatures }) }}</p>
            </template>
            <p v-if="offer.trialDays" class="mt-4">{{ tr('Essai de', 'Trial of') }} {{ offer.trialDays }} {{ tr('jours à la création d’une organisation professionnelle, sans prélèvement automatique.', 'days for new professional organisations, without automatic payment.') }}</p>
            <p class="my-4">{{ tr('Estimation indicative. Le tarif est recalculé à la commande selon votre portefeuille réel.', 'Estimate only. Your actual portfolio determines the price when ordering.') }}</p>
            <v-btn color="primary" to="/register">{{ $t('home.action_button') }}</v-btn>
          </v-card>
        </v-col>
      </v-row>
    </template>
    <v-btn class="mt-5" variant="text" to="/">{{ tr('Accueil', 'Home') }}</v-btn>
  </v-container>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import axios from 'axios'
import config from '@/config'

const { t, locale } = useI18n()
const tr = (fr, en) => locale.value.startsWith('fr') ? fr : en
const unit = key => t('plan.units.' + key)
const money = value => new Intl.NumberFormat(locale.value, { style: 'currency', currency: 'EUR' }).format(value)
const activities = ['syndic', 'management', 'letting']
const selected = ref(['syndic'])
const counts = reactive({ entities: 1, people: 0, lot: 0, rental: 0, collaborator: 0 })
const offer = ref()
const quote = ref()
const failed = ref(false)
const rates = computed(() => ({ entities: offer.value.entity, people: offer.value.person, ...offer.value.extras }))
const fields = computed(() => Object.keys(counts).filter(key => rates.value[key] > 0 && (key !== 'rental' || selected.value.includes('management'))))
const valid = n => (Number.isInteger(n) && n >= 0 && n <= 1000000) || tr('Nombre entier de 0 à 1 000 000', 'Whole number from 0 to 1,000,000')
const lines = computed(() => [
  ...['entities', 'people'].map(key => ({ key, count: quote.value[key], unit: rates.value[key] })),
  ...(quote.value.extras || [])
].filter(line => line.unit && line.count))
const api = config.VITE_API_BASE + '/plan/'
async function load () {
  failed.value = false
  try {
    offer.value = (await axios.get(api + 'pricing')).data
  } catch { failed.value = true }
}
onMounted(load)
watch([offer, selected, counts], (_, previous, cleanup) => {
  quote.value = null
  if (!offer.value?.enabled || !selected.value.length || fields.value.some(key => valid(counts[key]) !== true)) return
  const body = Object.fromEntries(fields.value.map(key => [key, counts[key]]))
  const controller = new AbortController()
  const timer = setTimeout(async () => {
    try {
      const result = await axios.post(api + 'estimate', { ...body, activities: selected.value }, { signal: controller.signal })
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
}, { deep: true })
</script>

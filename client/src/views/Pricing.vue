<template>
  <v-container style="max-width: 1080px" class="py-8">
    <h1 class="text-headline-large mb-4">{{ $t('plan.pricing') }}</h1>
    <v-alert v-if="unavailable || failed" type="warning" class="mb-4">
      {{ tr('Estimation indisponible.', 'Estimate unavailable.') }}
      <v-btn variant="text" @click="load">{{ tr('Réessayer', 'Retry') }}</v-btn>
    </v-alert>
    <v-progress-linear v-if="!catalog && !unavailable" indeterminate />
    <v-sheet v-if="catalog" class="pa-5 mb-6" rounded="lg" border>
      <h2 class="text-title-large mb-2">{{ tr('Auto-hébergement · Gratuit', 'Self-hosting · Free') }}</h2>
      <p>{{ tr('Sur votre serveur, toutes les fonctionnalités Syncoop, y compris Premium et Pro, sont gratuites, sans abonnement ni limite de durée.', 'On your server, all Syncoop features, including Premium and Pro, are free with no subscription or time limit.') }}</p>
      <p class="mt-2 text-body-small">{{ tr('Vous gérez l’hébergement et les sauvegardes. Les prestataires externes peuvent facturer leurs services, notamment les envois postaux et les signatures électroniques.', 'You manage hosting and backups. External providers may charge for services such as postal delivery and electronic signatures.') }}</p>
    </v-sheet>
    <template v-if="catalog?.enabled">
      <h2 class="text-headline-small mb-2">{{ tr('Syncoop hébergé · SaaS', 'Hosted Syncoop · SaaS') }}</h2>
      <p class="mb-4"><strong>{{ tr('Accès gratuit', 'Free access') }}</strong> · {{ tr('Comptabilité, votes, export des données et envoi de courriers avec votre propre compte.', 'Accounting, voting, data exports and letters sent with your own provider account.') }}</p>
      <v-row class="mb-3">
        <v-col v-for="item in catalog.offers" :key="item.level" cols="12" :md="catalog.offers.length > 1 ? 6 : 12">
          <v-card class="pa-4" height="100%" :variant="offer === item ? 'tonal' : 'outlined'" :color="offer === item ? 'primary' : undefined"
            :aria-pressed="offer === item" @click="level = item.level">
            <h3 class="text-title-large">{{ item.name }}</h3>
            <p>{{ item.level === 'pro' ? tr('Une organisation et tout son portefeuille', 'One organisation and its entire portfolio') : tr('Une copropriété, une SCI ou un propriétaire', 'One condominium, company or owner') }}</p>
            <strong>{{ tr('Forfait HT', 'Base fee excl. VAT') }} · {{ money(item.price) }} / {{ catalog.months }} {{ tr('mois', 'months') }}</strong>
            <p v-if="item.trialDays">{{ tr('Essai de', 'Trial of') }} {{ item.trialDays }} {{ tr('jours', 'days') }}</p>
            <p class="mt-2 text-body-small">{{ offer === item ? tr('Simulation affichée', 'Current estimate') : tr('Simuler cette offre', 'Estimate this plan') }}</p>
          </v-card>
        </v-col>
      </v-row>
      <ul class="ml-5 mb-5">
        <li v-if="catalog.bank">{{ $t('plan.bank') }}</li>
        <li v-if="catalog.lettersPerPerson">{{ tr('Courriers recommandés inclus', 'Registered letters included') }} · {{ catalog.lettersPerPerson.toLocaleString($i18n.locale) }} {{ tr('par personne, total arrondi à l’entier supérieur', 'per person, total rounded up') }}</li>
        <li v-if="catalog.signaturesPerEntity">{{ tr('Signature électronique', 'Electronic signatures') }} · {{ catalog.signaturesPerEntity }} {{ tr('documents par structure', 'documents per entity') }}</li>
        <li v-if="pro">{{ $t('plan.pro_covers') }}</li>
      </ul>
      <v-row>
        <v-col cols="12" md="7">
          <template v-if="pro">
            <h2 class="text-title-large">{{ tr('Vos activités', 'Your activities') }}</h2>
            <v-checkbox v-for="key in activities" :key="key" v-model="selected" :value="key" color="primary" hide-details density="compact"
              :label="unit(key) + (rates[key] ? ' · ' + money(rates[key]) : '')" />
            <p v-if="!selected.length" class="text-error">{{ tr('Sélectionnez une activité.', 'Select an activity.') }}</p>
          </template>
          <h2 v-if="fields.length" class="text-title-large mb-3" :class="{ 'mt-5': pro }">{{ pro ? tr('Votre portefeuille', 'Your portfolio') : tr('Votre structure', 'Your entity') }}</h2>
          <v-text-field v-for="key in fields" :key="key" v-model.number="counts[key]" type="number" min="0" max="1000000" step="1"
            :label="unit(key)" :suffix="'× ' + money(rates[key])" :rules="[valid]" variant="outlined" density="comfortable" />
          <p v-if="pro" class="text-body-small">{{ tr('Montants unitaires HT pour la période. Comptez les structures non archivées, chaque bien sous mandat de gestion actif une fois, et les gestionnaires et comptables hors propriétaire.', 'Unit prices exclude VAT for the period. Count unarchived entities, each property under an active management mandate once, and managers and accountants excluding the owner.') }}</p>
          <p v-else>{{ tr('Le tarif Premium couvre une seule structure. Les montants unitaires sont hors taxes pour toute la période.', 'Premium covers a single entity. Unit prices exclude VAT for the full period.') }}</p>
        </v-col>
        <v-col cols="12" md="5">
          <v-card variant="tonal" color="primary" class="pa-5" aria-live="polite">
            <h2 class="text-title-large mb-4">{{ offer.name }} · {{ catalog.months }} {{ tr('mois', 'months') }}</h2>
            <div class="d-flex justify-space-between"><span>{{ tr('Forfait', 'Base fee') }}</span><strong>{{ money(offer.price) }}</strong></div>
            <template v-if="quote">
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
    <v-btn class="mt-5" variant="text" to="/">{{ tr('Accueil', 'Home') }}</v-btn>
  </v-container>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { estimate, usePricing } from '@/services/pricing'

const { t, locale } = useI18n()
const tr = (fr, en) => locale.value.startsWith('fr') ? fr : en
const unit = key => t('plan.units.' + key)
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
const rates = computed(() => ({ entities: offer.value.entity, people: offer.value.person, ...offer.value.extras }))
const fields = computed(() => Object.keys(counts).filter(key => rates.value[key] > 0 && (key !== 'rental' || selected.value.includes('management'))))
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

<template>
  <template v-if="tiles">
    <v-progress-linear v-if="busy" indeterminate class="align-self-center" />
    <v-alert v-else-if="failed" type="warning" variant="tonal">
      {{ tr('Indicateurs indisponibles.', 'Indicators unavailable.') }}
      <v-btn variant="text" @click="load">{{ label('refresh') }}</v-btn>
    </v-alert>
    <template v-else-if="building">
      <LinkCard :title="label('arrears')" icon="mdi-clock-alert-outline" :to="financialOnly ? undefined : link(building, 'late')">
        <div class="mb-3">{{ tr('Lots en retard', 'Overdue lots') }} · {{ building.lateLots }} / {{ building.lots }}</div>
        <div class="text-headline-small" :class="{ 'text-error': building.arrears > 0 }">{{ money(building, building.arrears) }}</div>
        <div v-if="building.due" class="text-caption">{{ ratio(building.arrears, building.due) }} {{ tr('des sommes échues', 'of amounts due') }}</div>
      </LinkCard>
      <LinkCard :title="headers[3]" icon="mdi-chart-donut" :to="link(building, building.exercise ? 'accounting/exercise/' + building.exercise + '/statements' : 'expenses')">
        <div v-if="building.budget != null" class="mb-3">{{ money(building, building.spent) }} / {{ money(building, building.budget) }}</div>
        <div v-else class="mb-3">{{ tr('Aucun budget voté pour l’exercice en cours', 'No voted budget for the current year') }}</div>
        <div class="text-headline-small">{{ ratio(building.spent, building.budget) }}</div>
        <v-progress-linear v-if="building.budget" class="mt-2" rounded :model-value="Math.max(0, Math.min(100, building.spent / building.budget * 100))" :color="building.spent > building.budget ? 'error' : 'primary'" />
      </LinkCard>
      <template v-if="!financialOnly">
        <LinkCard v-if="reviews" :title="headers[4]" icon="mdi-file-check-outline" :to="link(building, 'expenses?tab=reviews')">
          <div class="mb-3">{{ tr('À valider ou à comptabiliser', 'To review or record') }}</div>
          <div class="text-headline-small">{{ building.reviews }}</div>
        </LinkCard>
        <LinkCard :title="tr('Assemblées générales', 'General meetings')" icon="mdi-gavel" :to="link(building, 'meeting')">
          <div class="mb-3">{{ tr('En préparation', 'Drafts') }}</div>
          <div class="text-headline-small">{{ building.meetings }}</div>
        </LinkCard>
        <LinkCard :title="tr('Résolution des incidents', 'Incident resolution')" icon="mdi-timer-outline" :to="link(building, 'matters')">
          <div class="mb-3">{{ tr('Incidents résolus en 365 jours', 'Resolved in the last 365 days') }} · {{ building.resolved }}</div>
          <div class="text-headline-small">{{ building.resolved ? average(building).toLocaleString(lang.language) + tr(' j', ' d') : '—' }}</div>
          <div class="text-caption">{{ tr('Délai moyen', 'Average time') }}</div>
        </LinkCard>
        <LinkCard :title="tr('Échéances à 90 jours', 'Due in 90 days')" icon="mdi-calendar-clock" :to="dates.length ? undefined : link(building, 'suppliers')">
          <div class="mb-3">{{ tr('Contrats et mandats', 'Contracts and mandates') }}</div>
          <div class="text-headline-small">{{ dates.length }}</div>
          <div v-if="dates.length" class="deadlines mt-2">
            <div v-for="(d, i) in dates" :key="i" class="mb-1">
              <router-link v-if="d.to" :to="d.to">{{ when(d.date) }} · {{ d.label }}</router-link>
              <span v-else>{{ when(d.date) }} · {{ d.label }}</span>
              <div class="text-caption">{{ kinds[d.type] }}</div>
            </div>
          </div>
        </LinkCard>
        <div class="tools">
          <v-btn variant="text" size="small" prepend-icon="mdi-download" @click="exportRows">{{ label('export') }}</v-btn>
          <v-btn variant="text" size="small" prepend-icon="mdi-refresh" @click="load">{{ label('refresh') }}</v-btn>
        </div>
      </template>
    </template>
  </template>
  <div v-else class="my-3">
    <v-btn variant="tonal" color="primary" prepend-icon="mdi-chart-box-outline" :append-icon="open ? 'mdi-chevron-up' : 'mdi-chevron-down'" :aria-expanded="open" @click="open = !open">{{ tr('Indicateurs', 'Indicators') }}</v-btn>
    <template v-if="open">
      <v-btn variant="text" :disabled="busy || !rows.length || failed" @click="exportRows">{{ label('export') }}</v-btn>
      <v-btn variant="text" :loading="busy" @click="load">{{ label('refresh') }}</v-btn>
      <v-progress-linear v-if="busy" indeterminate class="my-3" />
      <v-alert v-else-if="failed" type="warning" variant="tonal">{{ tr('Chargement incomplet. Actualisez pour réessayer.', 'Incomplete results. Refresh to try again.') }}</v-alert>
      <p v-else-if="!rows.length">{{ label('empty') }}</p>
      <template v-else>
        <v-table density="compact" class="my-3">
          <thead><tr><th v-for="header in headers" :key="header">{{ header }}</th></tr></thead>
          <tbody>
            <tr v-for="r in display" :key="r.id" :class="{ 'font-weight-bold': r.total }">
              <td>{{ r.name }}<div v-if="r.from" class="text-caption">{{ when(r.from) }} – {{ when(r.to) }}</div></td>
              <td><component :is="r.total ? 'span' : 'router-link'" :to="link(r, 'late')">{{ money(r, r.arrears) }}</component><div>{{ ratio(r.arrears, r.due) }} · {{ r.lateLots }}/{{ r.lots }} {{ label('lots').toLowerCase() }}</div></td>
              <td><component :is="r.account ? 'router-link' : 'span'" :to="link(r, 'accounting/exercise/' + r.exercise + '/account/' + r.account)">{{ money(r, r.cash) }}</component></td>
              <td><component :is="r.exercise ? 'router-link' : 'span'" :to="link(r, 'accounting/exercise/' + r.exercise + '/statements')">{{ ratio(r.spent, r.budget) }}</component>
                <div v-if="r.budget != null">{{ money(r, r.spent) }} / {{ money(r, r.budget) }}</div>
              </td>
              <td><router-link v-if="r.reviews && !r.total" :to="link(r, 'expenses?tab=reviews')">{{ r.reviews }}</router-link><span v-else>{{ r.reviews }}</span></td>
              <td><component :is="r.total ? 'span' : 'router-link'" :to="link(r, 'meeting')">{{ r.meetings }}</component></td>
              <td><component :is="r.total ? 'span' : 'router-link'" :to="link(r, 'matters')">{{ average(r) }} ({{ r.resolved }})</component></td>
              <td>{{ r.deadlines.length }}</td>
            </tr>
          </tbody>
        </v-table>
        <p class="text-caption">{{ tr('Impayés en proportion des sommes échues et nombre de lots en retard sur les exercices ouverts. Solde du compte principal et charges courantes sur budget voté de l’exercice ouvert. Délai moyen en jours des incidents résolus sur 365 jours (nombre entre parenthèses). Un tiret indique une valeur indisponible.', 'Arrears as a share of amounts past due and number of overdue lots in open years. Main account balance and operating expenses against the voted budget for the open year. Average days to close incidents resolved in the last 365 days (count in brackets). A dash indicates missing data.') }}</p>
        <v-list v-if="dates.length" max-height="240" density="compact">
          <v-list-item v-for="(d, i) in dates" :key="i" :title="when(d.date) + ' · ' + d.label" :subtitle="d.name + ' · ' + kinds[d.type]" :to="d.to" />
        </v-list>
      </template>
    </template>
  </div>
</template>

<script setup>
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { useLangStore } from '@/store/lang'
import { demo, profile } from '@/demo'
import LinkCard from './LinkCard.vue'
import BankService from '@/services/BankService'
import { csv, useOfficeText } from '@/views/HOA/officeText'

const props = defineProps({ tiles: Boolean, financialOnly: Boolean, reviews: Boolean, ids: { type: Array, required: true } })
const { tr, label, when } = useOfficeText()
const lang = useLangStore()
const open = ref(props.tiles)
const rows = ref([])
const building = computed(() => rows.value[0])
const busy = ref(false)
const failed = ref(false)
const headers = computed(() => [label('condo'), label('arrears'), tr('Solde bancaire', 'Bank balance'), tr('Budget consommé', 'Budget used'), tr('Factures à traiter', 'Invoices for review'), tr('AG en brouillon', 'Draft meetings'), tr('Incidents · jours', 'Incidents · days'), tr('Échéances à 90 j', 'Due in 90 days')])
const kinds = computed(() => ({ contract: tr('Fin du contrat', 'Contract end'), notice: tr('Préavis', 'Notice deadline'), mandate: tr('Fin du mandat', 'Mandate end') }))
const link = (r, path) => profile && !demo.pages.includes(path.split('?')[0]) ? undefined : '/condominium/' + r.id + '/' + path
const dates = computed(() => rows.value.flatMap(r => (r.deadlines || []).map(d => ({ ...d, name: r.name, to: d.office ? '/hoa/' + d.office + '/office?section=mandate&mandate=' + d.key : link(r, d.type === 'mandate' ? 'details?tab=governance' : 'suppliers') }))).sort((a, b) => a.date.localeCompare(b.date)))
const money = (r, v) => v == null ? '—' : new Intl.NumberFormat(lang.language, { style: 'currency', currency: r.currency }).format(v)
const ratio = (a, b) => b ? (100 * a / b).toLocaleString(lang.language, { maximumFractionDigits: 1 }) + ' %' : '—'
const average = r => r.resolved ? Math.round(r.days * 10 / r.resolved) / 10 : '—'
const display = computed(() => {
  const result = []
  for (const currency of new Set(rows.value.map(r => r.currency))) {
    const group = rows.value.filter(r => r.currency === currency)
    if (group.length > 1) {
      const total = { id: currency, currency, total: true, name: 'Total · ' + currency, deadlines: group.flatMap(r => r.deadlines) }
      for (const key of ['lots', 'lateLots', 'due', 'arrears', 'cash', 'spent', 'budget', 'reviews', 'meetings', 'resolved', 'days']) {
        if (group.every(r => r[key] != null)) total[key] = Math.round(group.reduce((sum, r) => sum + r[key], 0) * 100) / 100
      }
      result.push(total)
    }
    result.push(...group)
  }
  return result
})
function exportRows () {
  const [name, late, cash, budget, invoices, meetings, days, due] = headers.value
  csv([[name, label('from'), label('until'), tr('Devise', 'Currency'), late, tr('Sommes échues', 'Past due amounts'), tr('Taux d’impayés', 'Arrears rate'), tr('Lots en retard', 'Overdue lots'), label('lots'), cash, budget, tr('Budget voté', 'Voted budget'), tr('Consommation', 'Usage'), invoices, meetings, days, tr('Résolus', 'Resolved'), due],
    ...display.value.map(r => [r.name, r.from, r.to, r.currency, r.arrears, r.due, ratio(r.arrears, r.due), r.lateLots, r.lots, r.cash, r.spent, r.budget, ratio(r.spent, r.budget), r.reviews, r.meetings, average(r), r.resolved, r.deadlines.length])])
}

let version = 0
async function load () {
  const current = ++version
  rows.value = []
  failed.value = false
  busy.value = open.value
  if (!open.value) return
  const queue = [...props.ids]
  const results = []
  async function worker () {
    while (queue.length && current === version && !failed.value) {
      try { results.push(await BankService.call(queue.shift(), 'get', props.financialOnly ? '/indicators/financial' : '/indicators')) } catch {
        if (current === version) failed.value = true
      }
    }
  }
  await Promise.all([worker(), worker(), worker()])
  if (current !== version) return
  if (!failed.value) rows.value = results.sort((a, b) => a.name.localeCompare(b.name))
  busy.value = false
}
watch([open, () => props.financialOnly, () => props.ids.join(',')], load, { immediate: true })
onBeforeUnmount(() => { version++ })
</script>
<style scoped>
.tools { grid-column: 1 / -1; display: flex; flex-wrap: wrap; justify-content: flex-end; }
.deadlines { max-height: 7rem; overflow: auto; overflow-wrap: anywhere; }
td, th { white-space: nowrap; }
</style>

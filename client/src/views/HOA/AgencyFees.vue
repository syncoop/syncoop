<template>
  <v-dialog v-model="open" max-width="1140">
    <template #activator="{ props }"><v-btn v-bind="props">{{ tr('Préparer les honoraires', 'Review fees') }}</v-btn></template>
    <v-card :loading="busy" :title="tr('Préparation de la facturation', 'Billing preparation') + ' · ' + month">
      <v-card-text>
        <v-alert v-if="error" type="warning">{{ error }}</v-alert>
        <template v-else-if="!busy">
          <p>{{ tr('Montants du mois par mandat. Le reste à prélever est cumulé à fin de mois. Aucune facture ne sera émise.', 'Monthly amounts by mandate. Outstanding fees are cumulative at month end. No invoice will be issued.') }}</p>
          <v-alert v-if="rows.some(r => r.net === null)" type="warning" variant="tonal" class="my-3">
            {{ tr('Ventilation HT et TVA inconnue pour certains mandats. Vérifiez les taux avant facturation.', 'Missing VAT breakdown for some mandates. Check rates before invoicing.') }}
          </v-alert>
          <v-table density="compact" fixed-header max-height="480">
            <thead><tr><th v-for="header in headers" :key="header">{{ header }}</th></tr></thead>
            <tbody>
              <tr v-for="r in rows" :key="r.mandate">
                <td>{{ names.get(r.mandate) }}</td><td>{{ status(r) }}</td>
                <td v-for="field in amounts" :key="field" class="text-no-wrap">{{ display(r[field]) }}</td>
              </tr>
              <tr class="font-weight-bold">
                <td colspan="2">Total · {{ rows.length }}</td>
                <td v-for="field in amounts" :key="field" class="text-no-wrap">{{ display(total(field)) }}</td>
              </tr>
            </tbody>
          </v-table>
        </template>
      </v-card-text>
      <v-card-actions>
        <v-btn @click="open = false">{{ tr('Fermer', 'Close') }}</v-btn>
        <v-btn :disabled="busy || !rows.length" @click="exportRows">{{ tr('Exporter en centimes', 'Export in cents') }} · CSV</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
<script setup>
import { ref, computed, watch } from 'vue'
import api from '@/services/HOAService'
import { csv } from './officeText'
import { useAgency } from './agency'
const props = defineProps({ hoa: String, mandates: Array, month: String })
const { tr, money, label } = useAgency()
const open = ref(false)
const busy = ref(false)
const error = ref('')
const results = ref([])
const names = computed(() => new Map(props.mandates.map(m => [m._id, m.label])))
const rows = computed(() => results.value.filter(r => names.value.has(r.mandate)))
const amounts = ['net', 'vat', 'fees', 'collected', 'outstanding', 'costs', 'margin']
const headers = computed(() => [tr('Mandat', 'Mandate'), tr('Période', 'Period'), tr('HT', 'Net'), tr('TVA', 'VAT'), tr('TTC', 'Gross'),
  tr('Prélevé', 'Collected'), tr('Reste à prélever', 'Outstanding'), tr('Coûts', 'Costs'), tr('Marge indicative', 'Indicative margin')])
const status = r => r.closed ? tr('Clôturée', 'Closed') : tr('Ouverte', 'Open')
const display = value => value === null ? '—' : money(value)
const total = field => rows.value.some(r => r[field] === null) ? null : rows.value.reduce((sum, r) => sum + r[field], 0)
function exportRows () {
  csv([['Mois', ...headers.value], ...rows.value.map(r => [r.month, names.value.get(r.mandate), status(r), ...amounts.map(field => r[field])])])
}
watch(open, async visible => {
  if (!visible || busy.value) return
  busy.value = true
  results.value = []
  error.value = ''
  try { results.value = await api.office(props.hoa, '/agency/fees/' + props.month) }
  catch { error.value = label('error') } finally { busy.value = false }
})
</script>

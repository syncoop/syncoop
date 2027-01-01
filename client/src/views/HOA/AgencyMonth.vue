<template>
  <v-dialog v-model="open" :persistent="busy" max-width="860">
    <template #activator="{ props }"><v-btn v-bind="props">{{ tr('Traitements mensuels', 'Monthly processing') }}</v-btn></template>
    <v-card :title="tr('Loyers des mandats sélectionnés', 'Rent for selected mandates')" :loading="busy">
      <v-card-text>
        <v-text-field v-model="month" :disabled="busy" type="month" :max="today().slice(0, 7)" />
        <v-alert v-if="error" type="warning">{{ error }}</v-alert>
        <p>{{ tr('Appels', 'Calls') }} · {{ rows.length }} — {{ tr('En retard', 'Late') }} · {{ rows.filter(r => r.late).length }} — {{ tr('Quittances à créer', 'Receipts to generate') }} · {{ ready.length }}</p>
        <v-table density="compact" max-height="360">
          <thead><tr><th>{{ tr('Mandat', 'Mandate') }}</th><th>{{ tr('Reste dû', 'Due') }}</th><th>{{ tr('Envois automatiques', 'Automatic emails') }}</th><th>{{ tr('Quittance', 'Receipt') }}</th></tr></thead>
          <tbody>
            <tr v-for="r in rows" :key="r.call">
              <td><router-link :to="'/condominium/' + entity + '/lease/' + r.lease">{{ names.get(r.mandate) }} · {{ when(r.date) }}</router-link></td>
              <td :class="{ 'text-error': r.late }">{{ euro(r.remaining) }}</td>
              <td>{{ [r.notices && tr('Avis', 'Notices'), r.receipts && tr('Quittances', 'Receipts')].filter(Boolean).join(' · ') || '—' }}</td>
              <td>{{ r.receipt ? tr('Créée', 'Created') : r.ready ? tr('À créer', 'Ready') : '—' }}</td>
            </tr>
          </tbody>
        </v-table>
      </v-card-text>
      <v-card-actions>
        <v-btn :disabled="busy" @click="open = false">{{ tr('Fermer', 'Close') }}</v-btn>
        <v-btn v-if="write && ready.length" :disabled="busy" @click="generate">{{ tr('Créer sans envoyer', 'Generate without sending') }} · {{ ready.length }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
<script setup>
import { ref, computed, watch } from 'vue'
import api from '@/services/HOAService'
import sci from '@/services/SCIService'
import { today } from './officeText'
import { useAgency } from './agency'
const props = defineProps({ hoa: String, entity: String, mandates: Array, write: Boolean })
const { tr, euro, when, label } = useAgency()
const open = ref(false)
const month = ref(today().slice(0, 7))
const busy = ref(false)
const error = ref('')
const calls = ref([])
const names = computed(() => new Map(props.mandates.map(m => [m._id, m.label])))
const rows = computed(() => calls.value.filter(r => names.value.has(r.mandate)))
const ready = computed(() => rows.value.filter(r => r.ready))
watch([open, month], async () => {
  calls.value = []
  error.value = ''
  if (!open.value || !month.value) return
  busy.value = true
  try { calls.value = await api.office(props.hoa, '/agency/month/' + props.entity + '/' + month.value) }
  catch { error.value = label('error') } finally { busy.value = false }
})
async function generate () {
  if (busy.value || !window.confirm(tr('Créer ces quittances dans la GED ?', 'Generate these receipts in documents?'))) return
  busy.value = true
  error.value = ''
  try {
    for (const row of ready.value) {
      await sci.post(props.entity, '/call/' + row.call + '/receipt')
      row.receipt = true
      row.ready = false
    }
  } catch {
    error.value = tr('Traitement interrompu. Les quittances créées sont conservées. Vérifiez le bail avant de reprendre.', 'Processing stopped. Completed receipts were kept. Check the lease before resuming.')
  } finally { busy.value = false }
}
</script>

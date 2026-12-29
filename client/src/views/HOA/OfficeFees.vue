<template>
  <div class="mt-4">
    <p class="mb-3">{{ tr('Forfait réparti à terme à échoir, au prorata des jours pour les mois incomplets. Vérifiez la résolution, le contrat et le destinataire avant tout envoi.', 'Advance billing, prorated by day for partial months. Verify the vote, contract and customer before submission.') }}</p>
    <div class="d-flex flex-wrap ga-2">
      <v-text-field v-model="from" type="date" :label="label('from')" density="compact" />
      <v-text-field v-model="until" type="date" :label="label('until')" density="compact" />
      <v-btn variant="tonal" @click="download">{{ label('export') }}</v-btn>
    </div>
    <v-table density="compact" max-height="480">
      <thead><tr><th>{{ label('condo') }}</th><th>{{ label('title') }}</th><th>{{ label('from') }}</th><th>{{ label('until') }}</th><th>HT</th><th>TTC</th><th>{{ label('fees') }}</th></tr></thead>
      <tbody>
        <tr v-for="line in visible" :key="line.key">
          <td>{{ entity(line).name }}</td><td>{{ line.label }}</td><td>{{ when(line.from) }}</td><td>{{ when(line.to) }}</td>
          <td>{{ euro(line.amount) }}</td><td>{{ euro(total(line)) }}</td>
          <td>
            <span v-if="line.number">{{ label('issued') }} · {{ line.number }}</span>
            <span v-else-if="!line.approved">{{ tr('Décision à justifier', 'Approval required') }}</span>
            <span v-else-if="line.from > today()">{{ tr('À venir', 'Upcoming') }}</span>
            <span v-else-if="!entity(line).siren">{{ tr('SIREN manquant', 'Missing SIREN') }}</span>
            <v-checkbox v-else-if="data.owner" v-model="selected" :value="line.key" :label="label('pending')" hide-details />
            <span v-else>{{ label('pending') }}</span>
          </td>
        </tr>
      </tbody>
    </v-table>
    <p v-if="!visible.length" class="my-3">{{ label('empty') }}</p>
    <div v-if="batch.length && data.owner" class="mt-4">
      <div class="d-flex flex-wrap ga-2">
        <v-text-field v-model.trim="prefix" :label="label('prefix')" />
        <v-text-field v-model.number="first" type="number" min="1" :label="label('first')" />
        <v-text-field v-model="due" type="date" :min="today()" :label="label('due')" />
      </div>
      <p v-for="(row, i) in batch" :key="row.key">{{ prefix }}{{ first + i }} · {{ entity(row).name }} · {{ entity(row).siren }} · {{ entity(row).address?.street }} {{ entity(row).address?.postalcode }} {{ entity(row).address?.city }} · {{ euro(total(row)) }} TTC</p>
      <v-btn class="mt-3" color="primary" :loading="busy" :disabled="!first || !prefix || !due || batch.length > 50" @click="submit">{{ label('send') }} · {{ euro(batch.reduce((n, r) => n + total(r), 0)) }}</v-btn>
    </div>
    <v-alert v-if="message" class="mt-2" variant="tonal">{{ message }}</v-alert>
  </div>
</template>
<script setup>
import { ref, computed, watch } from 'vue'
import api from '@/services/HOAService'
import { csv, today, useOfficeText } from './officeText'

const props = defineProps({ data: Object, hoa: String, rows: Array, billed: Array })
const emit = defineEmits(['refresh'])
const { label, tr, when, euro } = useOfficeText()
const from = ref('')
const until = ref('')
const prefix = ref('HON-')
const first = ref()
const due = ref('')
const selected = ref([])
const message = ref('')
const busy = ref(false)
const visible = computed(() => [...props.rows, ...props.billed].filter(r => (!from.value || from.value <= r.from) && (!until.value || r.from <= until.value)).sort((a, b) => a.from.localeCompare(b.from)))
const batch = computed(() => visible.value.filter(r => !r.number && r.approved && selected.value.includes(r.key)))
watch(visible, () => { selected.value = [] })
const entity = r => props.data.entities.find(c => c.id === r.condo)
const total = line => Math.round(line.amount * (100 + line.rate)) / 100
function download () {
  csv([[label('condo'), label('title'), label('from'), label('until'), 'HT', 'TVA %', 'TTC', 'N°', label('stage')], ...visible.value.map(r => [entity(r).name, r.label, r.from, r.to, r.amount, r.rate, total(r), r.number, r.number ? label('issued') : r.approved ? label('pending') : '—'])])
}
async function submit () {
  if (busy.value || !window.confirm(tr('Transmettre ces factures à la plateforme connectée ?', 'Submit these invoices to the connected platform?'))) return
  busy.value = true
  try {
    const result = await api.office(props.hoa, '/issue', { prefix: prefix.value, first: first.value, due: due.value, selected: batch.value.map(({ key, version }) => ({ key, version })) })
    message.value = result.failed ? tr('Contrôlez la facture sur la plateforme avant toute reprise.', 'Check the platform before retrying.') + ' ' + result.failed : tr('Traitement terminé. Consultez le statut des factures dans les paramètres.', 'Processing complete. Review invoice status in settings.')
  } catch {
    message.value = tr('Traitement interrompu. Contrôlez les factures et les paramètres de la plateforme avant de reprendre.', 'Processing interrupted. Review invoices and platform settings before retrying.')
  } finally {
    selected.value = []
    first.value = null
    busy.value = false
    emit('refresh')
  }
}
</script>

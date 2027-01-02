<template>
  <div class="my-3">
    <v-table density="compact">
      <thead><tr>
        <th>{{ tr('Étape', 'Stage') }}</th><th>{{ tr('Dossiers', 'Files') }}</th>
        <th>{{ tr('Prix cumulés', 'Combined prices') }}</th><th>{{ tr('Commissions prévues TTC', 'Expected gross commissions') }}</th>
      </tr></thead>
      <tbody>
        <tr v-for="group in totals" :key="group.stage">
          <td>{{ name(group.stage) }}</td><td>{{ group.count }}</td>
          <td>{{ money(group.amount) }}</td><td>{{ group.unknown ? '—' : money(group.commission) }}</td>
        </tr>
      </tbody>
    </v-table>
    <p class="text-medium-emphasis">{{ tr('Suivi commercial uniquement. Le tiret indique une commission non renseignée.', 'Commercial tracking only. A dash means a missing commission.') }}</p>
    <v-btn v-if="write && editable.length" variant="tonal" @click="edit">{{ tr('Réviser le prix et la commission', 'Revise price and commission') }}</v-btn>
    <v-btn variant="text" @click="history">{{ tr('Exporter l’historique des prix', 'Export price history') }}</v-btn>
    <v-btn v-if="write" variant="text" @click="register">{{ tr('Registre des mandats (CSV)', 'Mandate register (CSV)') }}</v-btn>
    <FormDialog ref="dialog" />
  </div>
</template>
<script setup>
import { ref, computed } from 'vue'
import FormDialog from '@/components/FormDialog.vue'
import api from '@/services/HOAService'
import { csv } from './officeText'
import { useAgency } from './agency'
const props = defineProps({ hoa: String, rows: Array, write: Boolean })
const emit = defineEmits(['refresh'])
const { tr, name, money } = useAgency()
const dialog = ref()
const editable = computed(() => props.rows.filter(r => !r.accepted && !r.advert && !r.archived && !['deed', 'lost'].includes(r.stage)))
const totals = computed(() => {
  const groups = new Map()
  for (const row of props.rows) {
    const group = groups.get(row.stage) || { stage: row.stage, count: 0, amount: 0, commission: 0 }
    group.count++
    group.amount += row.amount
    group.commission += row.commission || 0
    if (row.commission == null) group.unknown = true
    groups.set(row.stage, group)
  }
  return [...groups.values()]
})
function edit () {
  dialog.value.open({
    title: name('sale'), button: tr('Continuer', 'Continue'),
    fields: [{ key: 'record', type: 'select', label: tr('Vente', 'Sale'), required: true,
      items: editable.value.map(r => ({ value: r._id, label: r.label + ' · ' + money(r.amount) })) }],
    save: ({ record }) => editable.value.find(r => r._id === record),
    saved: row => dialog.value.open({
      title: row.label, button: tr('Enregistrer', 'Save'),
      values: { amount: row.amount / 100, commission: row.commission == null ? null : row.commission / 100, date: row.date },
      fields: [
        { key: 'amount', type: 'money', required: true, min: 0.01, label: tr('Prix (€)', 'Price (€)') },
        { key: 'commission', type: 'money', required: true, label: tr('Commission TTC (€)', 'Gross commission (€)') },
        { key: 'date', type: 'date', required: true, label: tr('Prochaine échéance', 'Next deadline') }
      ],
      save: ({ amount, commission, date }) => api.agency(props.hoa, [{ kind: 'saleTerms', data: {
        record: row._id, revision: row.revision || 0, amount: Math.round(amount * 100), commission: Math.round(commission * 100), date
      } }]),
      saved: () => emit('refresh')
    })
  })
}
function register () {
  csv([['Mandat', 'Type', 'Vente', 'Contact', 'Bien', 'Début', 'Fin', 'Résiliation', 'Étape', 'Acte'],
    ...props.rows.filter(r => r.contract).map(r => [r.contract.number, r.contract.mandateType, r.label, r.contact,
      r.property, r.contract.date, r.contract.end, r.terminated, name(r.stage), r.deed?.date])])
}
function history () {
  csv([['Vente', 'Version', 'Étape', 'Échéance', 'Prix (ct)', 'Commission TTC (ct)'],
    ...props.rows.flatMap(row => [...(row.prices || []), row].map((r, i) => [row.label, i + 1, name(r.stage), r.date, r.amount, r.commission]))])
}
</script>

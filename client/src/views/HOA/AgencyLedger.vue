<template>
  <div class="my-4">
    <v-row v-if="mandates.length > 1" density="compact" class="mb-4">
      <v-col v-for="field in balances" :key="field" cols="6" sm="4" md="2">
        <v-card variant="tonal" class="pa-3"><div>{{ name(field) }}</div><strong>{{ money(sum(mandates, field)) }}</strong></v-card>
      </v-col>
    </v-row>
    <div class="d-flex ga-2 flex-wrap align-center mb-3">
      <template v-if="!example && mandates.length">
        <v-text-field v-model="month" type="month" :max="today().slice(0, 7)" :label="tr('Période PDF (vide pour tout)', 'PDF month (blank for all)')" clearable hide-details density="compact" />
        <v-btn v-if="mandates.length > 1 && mandates.length <= 100" @click="emit('report', { _id: mandates.map(m => m._id).join(','), label: 'mandats' }, month)">{{ tr('PDF groupé interne', 'Internal combined PDF') }}</v-btn>
      </template>
      <v-btn variant="tonal" @click="exportRows">{{ tr('Exporter le journal', 'Export journal') }}</v-btn>
      <v-btn v-if="owner && ready.length > 1" color="primary" @click="reserve(ready)">{{ name('reserve') }} · {{ ready.length }} · {{ money(sum(ready)) }}</v-btn>
    </div>
    <v-expansion-panels>
      <v-expansion-panel v-for="m in mandates" :key="m._id">
        <v-expansion-panel-title>
          <div>
            <strong>{{ m.label }} · {{ describe(m) }}</strong>
            <div class="mt-2">{{ when(m.date) }} — {{ when(m.end) }} · {{ m.basisPoints / 100 }} %</div>
            <div class="mt-2 d-flex flex-wrap ga-3">
              <span v-for="field in balances" :key="field">{{ name(field) }} {{ money(m.balance[field]) }}</span>
            </div>
          </div>
        </v-expansion-panel-title>
        <v-expansion-panel-text>
          <div class="d-flex ga-2 flex-wrap">
            <v-btn v-if="!example" variant="tonal" @click="emit('report', m, month)">PDF</v-btn>
            <template v-if="owner">
              <v-btn v-if="!history(m).length" @click="emit('edit', 'opening', { mandate: m._id })">{{ name('opening') }}</v-btn>
              <v-btn v-for="kind in ['receipt', 'expense', 'cost', 'collect']" :key="kind" @click="emit('edit', kind, { mandate: m._id })">{{ name(kind) }}</v-btn>
              <v-btn v-if="m.balance.available" @click="reserve([m])">{{ name('reserve') }}</v-btn>
            </template>
          </div>
          <v-table density="compact">
            <thead><tr><th>Date</th><th>{{ name('label') }}</th><th>{{ name('amount') }}</th><th>{{ name('fees') }}</th><th /></tr></thead>
            <tbody>
              <tr v-for="e in history(m)" :key="e._id">
                <td>{{ when(e.date) }}</td><td>{{ name(e.kind) }} · {{ e.label }}</td>
                <td>{{ money(e.lines.bank ?? e.lines.costs ?? e.lines.principal) }}</td><td>{{ money(-e.lines.fees || 0) }}</td>
                <td>
                  <template v-if="owner && !resolved.has(e._id)">
                    <template v-if="e.kind === 'reserve'">
                      <v-btn v-for="kind in ['settle', 'cancel']" :key="kind" size="small" @click="emit('edit', kind, { mandate: m._id, reservation: e._id })">{{ name(kind) }}</v-btn>
                    </template>
                    <v-btn v-else-if="!['reverse', 'cancel'].includes(e.kind)" size="small" @click="emit('edit', 'reverse', { mandate: m._id, original: e._id })">{{ name('reverse') }}</v-btn>
                  </template>
                </td>
              </tr>
            </tbody>
          </v-table>
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
  </div>
</template>
<script setup>
import { computed, ref } from 'vue'
import { csv, today } from './officeText'
import { useAgency } from './agency'
const props = defineProps({ mandates: Array, movements: Array, owner: Boolean, example: Boolean, describe: Function })
const emit = defineEmits(['edit', 'save', 'report'])
const { tr, money, name, when } = useAgency()
const month = ref('')
const balances = ['bank', 'available', 'pending', 'fees', 'collected', 'margin']
const ready = computed(() => props.mandates.filter(m => m.balance.available > 0))
const resolved = computed(() => new Set(props.movements.map(e => e.original || e.reservation)))
const history = m => props.movements.filter(e => e.mandate === m._id)
const sum = (list, field = 'available') => list.reduce((n, m) => n + m.balance[field], 0)
function reserve (list) {
  if (window.confirm(tr('Réserver sans envoyer de virement ?', 'Reserve without sending a transfer?') + ' ' + money(sum(list)))) {
    emit('save', list.map(m => ({ kind: 'reserve', data: { mandate: m._id, amount: m.balance.available } })))
  }
}
function exportRows () {
  const rows = props.mandates.flatMap(m => history(m).flatMap(e => Object.entries(e.lines).map(([account, amount]) =>
    [m.label, e.sequence, e.date, e.kind, e.label, account, Math.max(amount, 0), Math.max(-amount, 0), e._id, e.original || e.reservation])))
  csv([['Mandat', 'N°', 'Date', 'Type', 'Libellé', 'Compte', 'Débit (ct)', 'Crédit (ct)', 'ID', 'Lien'], ...rows])
}
</script>

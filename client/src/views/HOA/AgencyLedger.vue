<template>
  <div class="my-4">
    <v-row v-if="mandates.length > 1" density="compact" class="mb-4">
      <v-col v-for="field in balances" :key="field" cols="6" sm="4" md="2">
        <v-card variant="tonal" class="pa-3"><div>{{ name(field) }}</div><strong>{{ money(sum(mandates, field)) }}</strong></v-card>
      </v-col>
    </v-row>
    <div class="d-flex ga-2 flex-wrap align-center mb-3">
      <template v-if="!example && mandates.length">
        <v-text-field v-model="month" type="month" :max="today().slice(0, 7)" :label="tr('Mois du PDF et de la balance', 'Statement and trial balance month')" clearable hide-details density="compact" />
        <v-btn v-if="month" @click="exportBalance">{{ tr('Balance mensuelle', 'Monthly trial balance') }}</v-btn>
        <AgencyFees v-if="month" :owner="owner" :movements="movements" :key="month" :hoa="hoa" :month="month" :mandates="mandates" />
        <v-btn v-if="mandates.length > 1 && mandates.length <= 100" @click="emit('report', { _id: mandates.map(m => m._id).join(','), label: 'mandats' }, month)">{{ tr('PDF groupé interne', 'Internal combined PDF') }}</v-btn>
      </template>
      <v-btn variant="tonal" @click="exportRows">{{ tr('Exporter le journal', 'Export journal') }}</v-btn>
      <v-btn variant="tonal" @click="exportMandates">{{ tr('Registre des mandats', 'Mandate register') }}</v-btn>
      <AgencyTransfers v-if="owner && !example && pending.length" :hoa="hoa" :pending="pending" />
      <v-btn v-if="owner && ready.length > 1" color="primary" @click="reserve(ready)">{{ name('reserve') }} · {{ ready.length }} · {{ money(toPay(ready)) }}</v-btn>
    </div>
    <v-expansion-panels>
      <v-expansion-panel v-for="m in mandates" :key="m._id">
        <v-expansion-panel-title>
          <div>
            <strong>{{ m.label }} · {{ describe(m) }}</strong>
            <div class="mt-2">{{ when(m.date) }} — {{ when(m.end) }} · {{ m.basisPoints / 100 }} %</div>
            <div v-if="m.retention">{{ name('retention') }} · {{ money(m.retention) }}</div>
            <div v-if="m.closed">{{ tr('Clôturé jusqu’à', 'Closed through') }} {{ m.closed }}</div>
            <div class="mt-2 d-flex flex-wrap ga-3">
              <span v-for="field in balances" :key="field">{{ name(field) }} {{ money(m.balance[field]) }}</span>
            </div>
          </div>
        </v-expansion-panel-title>
        <v-expansion-panel-text>
          <div class="d-flex ga-2 flex-wrap">
            <v-btn v-if="!example" variant="tonal" @click="emit('report', m, month)">PDF</v-btn>
            <template v-if="owner">
              <v-btn v-if="!example" @click="emit('draft', m)">{{ tr('Projet de mandat PDF', 'Draft mandate PDF') }}</v-btn>
              <v-btn v-if="!example" @click="signed(m)">{{ tr('Archiver le mandat signé', 'File signed mandate') }}</v-btn>
              <v-btn v-for="(file, index) in m.signed" :key="file.document" :to="'/condominium/' + m.condo + '/document/' + file.document">PDF · {{ index + 1 }}</v-btn>
              <v-btn @click="emit('edit', 'term', { mandate: m._id, previous: m.end, end: m.end })">{{ name('term') }}</v-btn>
              <v-btn v-if="!example && month && month < today().slice(0, 7) && month >= m.date.slice(0, 7) && (!m.closed || month > m.closed)" @click="closeMonth(m)">
                {{ tr('Clôturer jusqu’à', 'Close through') }} {{ month }}
              </v-btn>
              <v-btn v-if="!history(m).length" @click="emit('edit', 'opening', { mandate: m._id })">{{ name('opening') }}</v-btn>
              <v-btn v-for="kind in ['receipt', 'expense', 'serviceFee', 'cost', 'collect']" :key="kind" @click="emit('edit', kind, { mandate: m._id })">{{ name(kind) }}</v-btn>
              <v-btn v-if="m.transferable" @click="reserve([m])">{{ name('reserve') }} · {{ money(m.transferable) }}</v-btn>
            </template>
          </div>
          <p v-for="(change, i) in m.amendments" :key="i">{{ when(change.at) }} · {{ when(change.previous) }} → {{ when(change.end) }} · {{ change.label }}</p>
          <v-table density="compact">
            <thead><tr><th>Date</th><th>{{ name('label') }}</th><th>{{ name('amount') }}</th><th>{{ name('fees') }}</th><th /></tr></thead>
            <tbody>
              <tr v-for="e in history(m)" :key="e._id">
                <td>{{ when(e.date) }}</td><td>{{ name(e.kind) }} · {{ e.label }} {{ e.serviceRef }} <v-chip v-if="e.lease" size="small">{{ tr('Bail', 'Lease') }} · {{ e.lease.slice(-6) }}</v-chip></td>
                <td>{{ money(e.lines.bank ?? e.lines.costs ?? e.lines.principal) }}</td><td>{{ money(-e.lines.fees || 0) }}
                  <div v-if="e.feeNet !== undefined">{{ tr('HT', 'Net') }} {{ money(e.feeNet) }} · {{ tr('TVA', 'VAT') }} {{ money(e.feeVat) }}</div>
                </td>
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
    <FormDialog ref="dialog" />
  </div>
</template>
<script setup>
import { computed, ref } from 'vue'
import { csv, today } from './officeText'
import { useAgency } from './agency'
import AgencyTransfers from './AgencyTransfers.vue'
import FormDialog from '@/components/FormDialog.vue'
import api from '@/services/HOAService'
import AgencyFees from './AgencyFees.vue'
const props = defineProps({ hoa: String, mandates: Array, movements: Array, owner: Boolean, example: Boolean, describe: Function })
const emit = defineEmits(['edit', 'save', 'report', 'draft', 'refresh'])
const { tr, money, name, when } = useAgency()
const dialog = ref()
function signed (m) {
  dialog.value.open({
    title: m.label, button: tr('Archiver', 'Archive'),
    fields: [{ key: 'file', type: 'file', accept: 'application/pdf', label: tr('Exemplaire signé · PDF', 'Signed copy · PDF'), required: true }],
    save: ({ file }) => {
      const data = new FormData()
      data.append('file', Array.isArray(file) ? file[0] : file)
      return api.office(props.hoa, '/agency/' + m._id + '/signed', data)
    },
    saved: () => emit('refresh')
  })
}
const month = ref('')
const balances = ['bank', 'available', 'pending', 'fees', 'collected', 'margin']
const ready = computed(() => props.mandates.filter(m => m.transferable > 0).slice(0, 500))
const toPay = list => list.reduce((n, m) => n + m.transferable, 0)
const resolved = computed(() => new Set(props.movements.map(e => e.original || e.reservation)))
const grouped = computed(() => {
  const map = new Map()
  for (const e of props.movements) {
    if (!map.has(e.mandate)) map.set(e.mandate, [])
    map.get(e.mandate).push(e)
  }
  return map
})
const history = m => grouped.value.get(m._id) || []
const pending = computed(() => props.mandates.flatMap(m => history(m).filter(e => e.kind === 'reserve' && !resolved.value.has(e._id))
  .map(e => ({ reservation: e._id, title: [m.label, props.describe(m), when(e.date), money(e.amount)].join(' · '), amount: e.amount }))))
const throughMonth = m => history(m).filter(e => e.date.slice(0, 7) <= month.value)
function closeMonth (m) {
  const entries = throughMonth(m)
  const bank = entries.reduce((n, e) => n + (e.lines.bank || 0), 0)
  const warning = tr('Après contrôle du solde bancaire, verrouiller définitivement toutes les écritures jusqu’à ce mois inclus ?', 'After checking the bank balance, permanently lock all entries through this month?')
  if (window.confirm([m.label, month.value, money(bank), warning].join(' · '))) {
    emit('save', [{ kind: 'close', data: { mandate: m._id, month: month.value, bank, sequence: entries.length } }])
  }
}
function exportBalance () {
  const rows = [['Mandat', 'Mois', 'Compte', 'Ouverture (ct)', 'Débit (ct)', 'Crédit (ct)', 'Clôture (ct)']]
  for (const m of props.mandates) {
    const accounts = new Map()
    for (const e of throughMonth(m)) {
      for (const [account, amount] of Object.entries(e.lines)) {
        const values = accounts.get(account) || [0, 0, 0]
        if (!e.date.startsWith(month.value)) values[0] += amount
        else values[amount > 0 ? 1 : 2] += Math.abs(amount)
        accounts.set(account, values)
      }
    }
    for (const [account, [opening, debit, credit]] of accounts) rows.push([m.label, month.value, account, opening, debit, credit, opening + debit - credit])
  }
  csv(rows)
}
const sum = (list, field = 'available') => list.reduce((n, m) => n + m.balance[field], 0)
function reserve (list) {
  if (window.confirm(tr('Réserver sans envoyer de virement ?', 'Reserve without sending a transfer?') + ' ' + money(toPay(list)))) {
    emit('save', list.map(m => ({ kind: 'reserve', data: { mandate: m._id, amount: m.transferable } })))
  }
}
function exportMandates () {
  const ordered = [...props.mandates].sort((a, b) => a.at.localeCompare(b.at))
  csv([['Mandat', 'Enregistré le', 'Dossier', 'Début', 'Fin initiale', 'Fin actuelle', 'Honoraires TTC (%)', 'TVA (%)', 'Réserve (ct)', 'Avenants'],
    ...ordered.map(m => [m.label, m.at, props.describe(m), m.date, m.amendments?.[0]?.previous || m.end, m.end, m.basisPoints / 100,
      m.vatRate === undefined ? '' : m.vatRate / 100, m.retention || 0, m.amendments?.length || 0])])
}
function exportRows () {
  const rows = props.mandates.flatMap(m => history(m).flatMap(e => Object.entries(e.lines).map(([account, amount]) =>
    [m.label, e.sequence, e.date, e.kind, e.label, account, Math.max(amount, 0), Math.max(-amount, 0), e._id, e.original || e.reservation])))
  csv([['Mandat', 'N°', 'Date', 'Type', 'Libellé', 'Compte', 'Débit (ct)', 'Crédit (ct)', 'ID', 'Lien'], ...rows])
}
</script>

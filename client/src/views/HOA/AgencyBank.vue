<template>
  <v-dialog max-width="950" @update:model-value="open => open && run()">
    <template #activator="{ props: button }"><v-btn v-bind="button">{{ tr('Rapprochement bancaire', 'Bank reconciliation') }}</v-btn></template>
    <template #default="{ isActive }">
      <v-card :loading="busy" :disabled="busy" :title="tr('Compte mandants de l’organisation', 'Organisation client account')">
        <v-card-text>
          <v-alert v-if="error" type="error">{{ error }}</v-alert>
          <v-file-input v-if="write" :label="tr('Importer un relevé', 'Import statement') + ' · CSV, OFX, CAMT, CFONB'" @update:model-value="file => file && run(() => upload(file))" />
          <v-text-field type="date" v-model="until" :label="tr('Situation au', 'Through')" @change="observed = ''; run()" />
          <template v-if="data && data.until === until">
            {{ tr('Banque au journal', 'Cash ledger') }} {{ money(data.balance.bank) }} · {{ tr('Fonds attendus', 'Expected funds') }} {{ money(data.funds) }}
            <v-text-field type="number" step="0.01" v-model="observed" :label="tr('Solde du relevé (€)', 'Statement balance (€)')" />
            <v-alert v-if="observed !== ''" :type="gap ? 'warning' : 'success'">{{ tr('Écart', 'Difference') }} {{ money(gap) }}</v-alert>
            <v-btn @click="download">CSV</v-btn>
            {{ tr('À identifier', 'Unidentified') }} {{ data.rows.filter(r => !r.entry && !r.reason).length }}
            <div v-for="r in data.rows" :key="r.id" class="my-4">
              <strong>{{ r.date }} · {{ r.label }} {{ r.reference }} · {{ money(r.amount) }}</strong>
              <div v-if="r.entry || r.reason">{{ r.reason || title(data.movements.find(m => m.id === r.entry)) || r.entry }}
                <v-btn v-if="write" @click="match(r, 'unlink')">{{ tr('Annuler', 'Undo') }}</v-btn>
              </div>
              <div v-else-if="write">
                <v-select v-model="r.choice" :items="data.movements.filter(m => !m.matched && m.amount === r.amount && m.kind !== 'opening')" :item-title="title" item-value="id" :label="r.suggestion ? tr('Suggestion à vérifier', 'Check suggestion') : tr('Mouvement', 'Entry')" />
                <v-btn :disabled="!r.choice" @click="match(r, 'link')">{{ tr('Rapprocher', 'Match') }}</v-btn>
                <v-btn @click="match(r, 'exclude')">{{ tr('Écarter', 'Exclude') }}</v-btn>
              </div>
            </div>
            <details><summary>{{ tr('Journal non rapproché', 'Unmatched journal') }}</summary>
              <p v-for="m in data.movements.filter(m => !m.matched && m.kind !== 'opening')" :key="m.id">{{ title(m) }} · {{ money(m.amount) }}</p>
            </details>
          </template>
        </v-card-text>
        <v-card-actions><v-btn @click="isActive.value = false">{{ tr('Fermer', 'Close') }}</v-btn></v-card-actions>
      </v-card>
    </template>
  </v-dialog>
</template>
<script setup>
import { ref, computed } from 'vue'
import api from '@/services/HOAService'
import { csv, today } from './officeText'
import { useAgency } from './agency'
const props = defineProps({ hoa: String, write: Boolean })
const { tr, money } = useAgency()
const busy = ref(false)
const error = ref('')
const data = ref()
const until = ref(today())
const observed = ref('')
const gap = computed(() => Math.round(observed.value * 100) - data.value.balance.bank)
const title = m => m && [m.date, m.kind, m.label, m.mandate].join(' · ')
async function run (action) {
  busy.value = true
  error.value = ''
  try {
    await action?.()
    const result = await api.bankReview(props.hoa, until.value)
    for (const r of result.rows) r.choice = r.suggestion
    data.value = result
  } catch (e) { error.value = e.data?.message || e.message || tr('Échec du rapprochement', 'Reconciliation failed') } finally { busy.value = false }
}
async function upload (file) {
  const send = confirm => api.bankImport(props.hoa, file, confirm ? { confirm } : {})
  const p = await send()
  if (!window.confirm(tr('Importer ces lignes ?', 'Import rows?') + ' ' + p.count + ' · ' + p.first.date + ' – ' + p.last.date)) return
  const result = await send(p.digest)
  until.value = p.end || p.last.date
  observed.value = p.end && p.balance != null ? p.balance / 100 : ''
  window.alert(tr('Nouvelles lignes', 'New rows') + ' · ' + result.inserted)
}
function match (r, action) {
  const reason = action === 'exclude' ? window.prompt(tr('Motif', 'Reason')) : undefined
  if (action === 'exclude' && !reason) return
  run(() => api.bankMatch(props.hoa, { action, line: r.id, reason, entry: r.choice, previous: r.entry || r.reason }))
}
function download () {
  csv([['Date', 'Label', 'EUR', 'Reference', 'Journal', 'Exclusion'], ...data.value.rows.map(r => [r.date, r.label, r.amount / 100, r.reference, r.entry, r.reason])])
}
</script>

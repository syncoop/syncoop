<template>
  <div class="py-3">
    <v-progress-linear v-if="busy" indeterminate />
    <p v-if="!busy && !pending.length">{{ $t('expense.empty') }}</p>
    <v-card v-for="row in pending" :key="row._id" class="mb-3 pa-4" variant="outlined">
      <div class="d-flex align-center flex-wrap ga-2">
        <strong>{{ row.expense.label }}</strong>
        <MoneyValue :value="row.expense.amount" nomark />
        <v-btn v-if="row.expense.document && store.canAudit" variant="text" prepend-icon="mdi-paperclip" :to="base + '/document/' + row.expense.document">{{ $t('invoice.open') }}</v-btn>
        <v-btn v-if="row.expense.document && !store.canAudit" variant="text" prepend-icon="mdi-paperclip" @click="openFile(row)">{{ $t('invoice.open') }}</v-btn>
      </div>
      <p>{{ [$date(row.expense.fromdate), row.expense.invoice?.supplier, row.expense.invoice?.number, categories.find(c => c._id === row.expense.category)?.label, budget(row)?.label].filter(Boolean).join(' · ') }}</p>
      <p class="text-body-small">{{ [row.authorName, $date(row.submitted), row.endorsedBy ? $t('expense.endorsed') + ' · ' + row.endorsedBy : row.assignedName || (row.seats && $t('expense.council'))].filter(Boolean).join(' · ') }}</p>
      <p v-if="row.expense.note">{{ row.expense.note }}</p>
      <v-alert v-if="budget(row)?.amount > 0 && row.expense.amount > budget(row).amount" type="warning" variant="tonal">{{ $t('expense.over', { amount: formatAmount(budget(row).amount) + ' ' + store.locale.unit_money_acronym }) }}</v-alert>
      <template v-if="(store.hasWritePermission && row.canDecide) || (store.canParticipate && row.canAdvise)">
        <DuplicateWarning v-if="store.hasWritePermission" :condoid="store.id" :values="{ ...row.expense.invoice, date: row.expense.fromdate, total: row.expense.amount }" />
        <v-text-field v-if="refusing === row._id" v-model="reason" class="mt-3" :label="$t('expense.reason')" maxlength="500" />
        <div class="d-flex flex-wrap ga-2 mt-3">
          <v-btn v-if="refusing !== row._id" :disabled="busy" color="primary" @click="decide(row, 'approved')">{{ $t(row.canAdvise ? 'expense.advise' : 'expense.approve') }}</v-btn>
          <v-btn v-else :disabled="busy" @click="refusing = null">{{ $t('form.cancel') }}</v-btn>
          <v-btn :disabled="busy || (refusing === row._id && !reason.trim())" variant="text" color="error" @click="refuse(row)">{{ $t('expense.refuse') }}</v-btn>
        </div>
      </template>
      <v-btn v-if="store.hasWritePermission && row.canWithdraw && !row.canDecide && !row.canAdvise" variant="text" :disabled="busy" @click="decide(row, 'withdrawn')">{{ $t('expense.withdraw') }}</v-btn>
    </v-card>
    <details v-if="history.length" class="mt-4">
      <summary>{{ $t('expense.history') }} ({{ history.length }})</summary>
      <v-list>
        <v-list-item v-for="row in history" :key="row._id" :title="row.expense.label + ' · ' + $t('expense.' + row.state)"
          :subtitle="[row.reviewerName || row.reviewer, $date(row.decided), row.reason].filter(Boolean).join(' · ')">
          <template #append><MoneyValue :value="row.expense.amount" nomark /></template>
        </v-list-item>
      </v-list>
    </details>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useCondoStore } from '@/store/condo'
import { formatAmount } from '@/plugins/format'
import ConnectorService from '@/services/ConnectorService'
import { download } from '@/utils/download'
import BankService from '@/services/BankService'
import ExpenseService from '@/services/ExpenseService'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import MoneyValue from './MoneyValue.vue'
import DuplicateWarning from './DuplicateWarning.vue'

const emit = defineEmits(['recorded'])
const store = useCondoStore()
const base = '/condominium/' + store.id
const rows = ref([])
const budgets = ref([])
const categories = ref([])
const busy = ref(true)
const refusing = ref()
const reason = ref('')
const pending = computed(() => rows.value.filter(r => ['pending', 'endorsed'].includes(r.state)))
const history = computed(() => rows.value.filter(r => !['pending', 'endorsed'].includes(r.state)).sort((a, b) => b.decided.localeCompare(a.decided)))
const budget = row => budgets.value.find(b => b._id === row.expense.budget)

async function openFile (row) {
  try {
    const file = await ConnectorService.getFile(store.id, '/expense-reviews/' + row._id + '/file')
    download('invoice.' + (file.type === 'application/pdf' ? 'pdf' : 'jpg'), file, file.type)
  } catch (error) { UIService.showRestError(error) }
}
function refuse (row) {
  if (refusing.value === row._id) return decide(row, 'refused')
  refusing.value = row._id
  reason.value = ''
}
async function decide (row, state) {
  busy.value = true
  try {
    await BankService.call(store.id, 'post', '/expense-reviews/' + row._id + (row.canAdvise ? '/advice' : ''), { state, reason: reason.value })
    if (state === 'approved' && !row.canAdvise) emit('recorded')
    refusing.value = null
  } catch (error) { UIService.showRestError(error) }
  await refresh()
}
async function refresh () {
  try {
    rows.value = await BankService.call(store.id, 'get', '/expense-reviews')
  } catch (error) { UIService.showRestError(error) } finally { busy.value = false }
}
onMounted(async () => {
  if (!store.canAudit) return refresh()
  try {
    categories.value = await ExpenseService.getCategories(store.locale.region)
    budgets.value = await CondominiumService.getBudgets(store.id)
  } catch (error) { UIService.showRestError(error) }
  await refresh()
})
</script>

<template>
  <div class="w-100">
    <h3 class="text-headline-large mb-5">{{ call ? data?.label || t('fundraising.title') : t('worksplan.fund.title') }}</h3>
    <div class="d-flex flex-wrap ga-2 mb-4">
      <v-btn variant="tonal" :to="'/condominium/' + condo.id + '/fundraisings'">{{ t('menu.fundraising') }}</v-btn>
      <v-btn v-if="call" variant="tonal" :to="'/condominium/' + condo.id + '/worksfund'">{{ t('worksplan.fund.title') }}</v-btn>
      <v-chip v-if="call && data">{{ t('fundraising.state_' + data.state) }}</v-chip>
    </div>
    <template v-if="data">
      <v-row>
        <v-col v-for="key in metrics" :key="key" cols="12" sm="6" :lg="call ? 3 : 4">
          <v-card variant="tonal" color="primary" height="100%">
            <v-card-text>
              {{ call ? metricTitle(key) : label(overviewTitles[key] || key) }}
              <div class="text-headline-small mt-2">{{ money(data[key]) }}</div>
              <small v-if="key === 'balance'">{{ label('balance') }}</small>
            </v-card-text>
          </v-card>
        </v-col>
      </v-row>
      <p class="my-4">{{ label(call ? 'callHelp' : 'scope') }}</p>
      <v-alert v-if="data.incomplete" type="warning" class="mb-4">{{ label('incomplete') }}</v-alert>
      <v-card v-if="data.calls?.length" class="mb-5">
        <v-card-title class="text-wrap">{{ label('schedule') }}</v-card-title>
        <v-card-text>{{ label('scheduleHelp') }}</v-card-text>
        <v-data-table :items="data.calls" :headers="headers(['label', 'state', 'fundPlanned', 'fundCalled'])" :items-per-page="5" :items-per-page-options="[5, 10, 25]">
          <template #item.label="{ item }"><router-link :to="{ query: { call: item._id } }">{{ item.label }}</router-link></template>
          <template #item.state="{ item }">{{ t('fundraising.state_' + item.state) }}</template>
          <template #item.fundPlanned="{ item }">{{ money(item.fundPlanned) }}</template>
          <template #item.fundCalled="{ item }">{{ money(item.fundCalled) }}</template>
        </v-data-table>
      </v-card>
      <v-alert v-if="data.unallocated" type="info" variant="tonal" class="mb-4">{{ label('unallocated') }} · {{ money(data.unallocated) }}</v-alert>
      <v-tabs v-model="tab" show-arrows color="primary">
        <v-tab v-for="key in tabs" :key="key" :value="key">{{ key === 'schedule' ? t('fundraising.splits') : label(key) }}</v-tab>
      </v-tabs>
      <v-progress-linear v-if="busy" indeterminate />
      <v-card class="mt-4">
        <v-data-table v-if="tab === 'schedule'" :items="data.dates" :headers="headers(['date', 'due', 'budget', 'planned', 'called'])">
          <template #item.date="{ item }">{{ day(item.date) }}</template>
          <template #item.due="{ item }">{{ day(item.due) }}</template>
          <template #item.budget="{ item }">{{ item.budget }}<div v-if="item.type" class="text-medium-emphasis">{{ t('budget.type_' + item.type) }}</div></template>
          <template #item.planned="{ item }">{{ money(item.planned) }}</template>
          <template #item.called="{ item }">{{ money(item.called) }}</template>
        </v-data-table>
        <v-data-table v-if="tab === 'history'" :items="data.movements" :headers="headers(['date', 'label', 'lot', 'amount', 'decision'])">
          <template #item.date="{ item }">{{ day(item.date) }}</template>
          <template #item.amount="{ item }">{{ money(item.amount) }}</template>
          <template #item.decision="{ item }">
            <span v-if="item.canceled">{{ label('canceled') }}</span>
            <v-select v-else-if="item.funding && writable" :model-value="item.decision?._id" :items="decisions" item-title="title" item-value="_id" density="compact" hide-details clearable :disabled="busy" :label="label('decision')" @update:model-value="decision => save({ type: 'use', funding: item.funding, decision })" />
            <span v-else>{{ item.decision?.label }}</span>
          </template>
        </v-data-table>
        <v-data-table v-if="tab === 'lots'" :items="data.lots" :headers="headers(call ? ['num', 'planned', 'called', 'received', 'remaining'] : ['num', 'called', 'received', 'remaining', 'used', 'net'])">
          <template v-for="key in ['planned', 'called', 'received', 'remaining', 'used', 'net']" :key="key" #[`item.${key}`]="{ item }">{{ money(item[key]) }}</template>
        </v-data-table>
        <template v-if="tab === 'receipts'">
          <v-card-text>{{ label(call ? 'allocateCall' : 'allocate') }}</v-card-text>
          <v-data-table :items="data.receipts" :headers="headers(['date', 'label', 'lot', ...(call ? ['budget'] : []), 'amount', 'received'])">
            <template #item.date="{ item }">{{ day(item.date) }}</template>
            <template #item.amount="{ item }">{{ money(item.amount) }}</template>
            <template #item.received="{ item }">
              <v-btn v-if="writable" variant="text" color="primary" :disabled="busy" @click="amount = item.assignedAmount; receipt = item">{{ money(item.received) }} · {{ t('form.edit') }}</v-btn>
              <span v-else>{{ money(item.received) }}</span>
            </template>
          </v-data-table>
        </template>
        <v-card-text v-if="tab === 'bank'">
          <v-select :label="label('account')" :items="data.accounts" item-title="label" item-value="_id" :model-value="data.account" clearable :disabled="!writable || busy" @update:model-value="account => save({ type: 'account', account })" />
          <v-btn class="mb-4" variant="tonal" :to="{ path: '/condominium/' + condo.id + '/bank', query: { reconcile: data.account } }">{{ t(data.account ? 'bank.reconciliation' : 'bank.title') }}</v-btn>
          <div v-if="data.reconciliation" class="mb-5">
            <p v-if="data.reconciliation.date">{{ label('statement') }} · {{ day(data.reconciliation.date) }} · {{ money(data.reconciliation.bank) }}</p>
            <p v-else>{{ label('noStatement') }}</p>
            <p>{{ label('books') }} · {{ money(data.reconciliation.books) }}</p>
            <strong v-if="data.reconciliation.date">{{ label('difference') }} · {{ money(data.reconciliation.difference) }}</strong>
          </div>
          <h4>{{ label('earnings') }} · {{ money(data.earnings) }}</h4>
          <p class="mb-3">{{ label('interestHelp') }}</p>
          <v-checkbox v-for="row in data.interest" :key="row.key" :model-value="row.selected" hide-details :disabled="!writable || busy" :label="[day(row.date), row.bank, row.label, money(row.amount)].join(' · ')" @update:model-value="selected => save({ type: 'interest', key: row.key, selected })" />
        </v-card-text>
        <v-card-text v-if="tab === 'pauses'">
          <p class="mb-4">{{ label('pauseHelp') }}</p>
          <div v-for="pause in data.pauses" :key="pause.key" class="mb-4">
            <strong>{{ day(pause.from) }} – {{ day(pause.until) }}</strong> · {{ pause.decision.label }}
            <v-btn v-if="writable" variant="text" @click="decision = pause.decision._id; from = pause.from.slice(0, 10); until = pause.until.slice(0, 10)">{{ t('form.edit') }}</v-btn>
          </div>
          <template v-if="writable">
            <v-select v-model="decision" :items="decisions" item-title="title" item-value="_id" :label="label('decision')" />
            <v-row>
              <v-col><v-text-field v-model="from" type="date" :label="label('from')" /></v-col>
              <v-col><v-text-field v-model="until" type="date" :label="label('until')" /></v-col>
            </v-row>
            <v-btn color="primary" :disabled="busy || !decision || !from || !until || until < from" @click="save({ type: 'pause', decision, from, until })">{{ t('form.save') }}</v-btn>
          </template>
        </v-card-text>
      </v-card>
      <v-dialog :model-value="!!receipt" max-width="420" @update:model-value="receipt = null">
        <v-card v-if="receipt" :title="label('received')">
          <v-card-text>
            <p class="mb-4">{{ receipt.label }} · {{ money(receipt.amount) }}</p>
            <p>{{ call ? receipt.budget : label('direct') }} · {{ label('lot') }} {{ receipt.lot }}</p>
            <p class="mb-4">{{ label('available') }} · {{ money(receipt.available) }}</p>
            <v-text-field v-model.number="amount" type="number" step="0.01" min="0" :max="receipt.available" :label="label('amount')" :suffix="condo.locale.unit_money_acronym" />
          </v-card-text>
          <v-card-actions>
            <v-btn @click="receipt = null">{{ t('form.cancel') }}</v-btn>
            <v-btn color="primary" :disabled="busy || !Number.isFinite(amount) || amount < 0 || amount > receipt.available" @click="save({ type: 'receipt', key: receipt.key, amount, call })">{{ t('form.save') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>
    </template>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useCondoStore } from '@/store/condo'
import FundingService from '@/services/FundingService'
import UIService from '@/services/UIService'
import { formatAmount } from '@/plugins/format'
import { formatDay as day } from '@/utils/sci'

const { t } = useI18n()
const condo = useCondoStore()
const route = useRoute()
const call = computed(() => route.query.call || undefined)
const callMetrics = ['planned', 'called', 'received', 'remaining']
const metrics = computed(() => call.value ? callMetrics : [...callMetrics, 'used', 'balance'])
const overviewTitles = { planned: 'plannedContributions', received: 'receivedContributions', remaining: 'outstanding', balance: 'fundBalance' }
const tabs = computed(() => call.value ? ['schedule', 'lots', 'receipts'] : ['history', 'lots', 'receipts', 'bank', 'pauses'])
const writable = computed(() => condo.hasWritePermission)
const tab = ref('history')
const data = ref(null)
const busy = ref(false)
const receipt = ref(null)
const amount = ref(0)
const decision = ref(null)
const from = ref('')
const until = ref('')
const decisions = computed(() => data.value.decisions.map(item => ({ ...item, title: day(item.date) + ' · ' + item.label })))
const label = key => t('reserve.' + key)
const money = value => formatAmount(value) + ' ' + condo.locale.unit_money_acronym
const metricTitle = key => {
  if (key === 'state') return t('fundraising.state')
  if (call.value && key === 'called') return label('posted')
  if (call.value && key === 'remaining') return label('outstanding')
  return label(key)
}
const headers = keys => keys.map(key => ({ key, title: metricTitle(key) }))

async function load () {
  const id = condo.id
  const selected = call.value
  try {
    const result = await FundingService.call('get', id + '/worksfund/ledger' + (selected ? '?call=' + encodeURIComponent(selected) : ''))
    if (condo.id === id && selected === call.value) data.value = result
  } catch (error) {
    UIService.showRestError(error)
  }
}
watch([() => condo.id, call], ([id]) => {
  tab.value = call.value ? 'schedule' : 'history'
  data.value = receipt.value = decision.value = null
  from.value = until.value = ''
  if (id && condo.canAudit && !condo.isSCI) load()
}, { immediate: true })

async function save (body) {
  if (busy.value || !writable.value) return
  busy.value = true
  try {
    await FundingService.call('put', condo.id + '/worksfund/ledger', body)
    receipt.value = decision.value = null
    from.value = until.value = ''
    await load()
  } catch (error) {
    UIService.showRestError(error)
    await load()
  } finally {
    busy.value = false
  }
}
</script>

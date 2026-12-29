<template>
  <div>
    <v-btn v-if="condoStore.canAudit" variant="tonal" :to="'/condominium/' + condoid + '/worksfund'">{{ $t('worksplan.fund.title') }}</v-btn>
    <p class="my-4">{{ $t('funding.help') }}</p>
    <div v-if="!readOnly" class="d-flex flex-wrap ga-2 mb-4">
      <v-btn color="primary" @click="add('loan')">{{ $t('funding.add_loan') }}</v-btn>
      <v-btn color="primary" :disabled="works.length === 0" @click="add('subsidy')">{{ $t('funding.add_subsidy') }}</v-btn>
      <v-btn v-if="worksfund > 0" color="primary" :disabled="works.length === 0" @click="add('worksfund')">{{ $t('funding.add_worksfund', { amount: formatAmount(worksfund) + ' ' + condoStore.locale.unit_money_acronym }) }}</v-btn>
    </div>
    <v-table v-if="fundings.length > 0" density="compact">
      <thead>
        <tr>
          <th>{{ $t('funding.label') }}</th>
          <th class="text-right">{{ $t('funding.amount') }}</th>
          <th class="text-right">{{ $t('funding.received') }}</th>
          <th class="text-right">{{ $t('funding.expected') }}</th>
          <th class="text-right">{{ $t('funding.remaining') }}</th>
          <th v-if="!readOnly"></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="funding in fundings" :key="funding._id">
          <td>
            <strong>{{ funding.label }}</strong> - {{ $t('funding.' + funding.type) }}<br />
            {{ getWorks(funding) }}
            <template v-if="funding.type === 'loan' && funding.remaining > 0 && funding.next">
              <br />{{ $t('funding.next', { amount: formatAmount(funding.next.total) + ' ' + condoStore.locale.unit_money_acronym, date: $date(funding.next.date) }) }}
            </template>
          </td>
          <td class="text-right text-no-wrap"><MoneyValue :value="funding.amount" nomark /></td>
          <td class="text-right text-no-wrap"><MoneyValue :value="funding.received" nomark nozero /></td>
          <td class="text-right text-no-wrap"><MoneyValue :value="funding.expected" nomark nozero /></td>
          <td class="text-right text-no-wrap"><MoneyValue :value="funding.remaining" nomark nozero /></td>
          <td v-if="!readOnly" class="text-right text-no-wrap">
            <template v-if="funding.expected > 0">
              <v-btn icon="mdi-cash-plus" variant="text" size="small" :title="$t('funding.receive')" @click="receive(funding)"></v-btn>
              <v-btn icon="mdi-check" variant="text" size="small" :title="$t('funding.settle')" @click="confirm(funding, 'settle')"></v-btn>
            </template>
            <v-btn icon="mdi-delete" variant="text" size="small" :title="$t('form.remove')" @click="confirm(funding, 'remove')"></v-btn>
          </td>
        </tr>
      </tbody>
    </v-table>
    <p v-else class="text-medium-emphasis">{{ $t('funding.empty') }}</p>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import { formatAmount } from '@/plugins/format'
import FormDialog from '@/components/FormDialog.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import CondominiumService from '@/services/CondominiumService'
import FundingService from '@/services/FundingService'
import UIService from '@/services/UIService'

export default {
  name: 'Fundings',
  components: {
    FormDialog,
    MoneyValue
  },
  props: {
    condoid: { type: String, required: true },
    readOnly: Boolean
  },
  data: () => ({
    fundings: [],
    budgets: [],
    worksfund: 0
  }),
  computed: {
    ...mapStores(useCondoStore),
    works () {
      return this.budgets.filter(({ type, finished }) => type === 'exceptional' && !finished)
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    formatAmount,
    async refresh () {
      try {
        [this.fundings, this.budgets, { amount: this.worksfund }] = await Promise.all([FundingService.getAll(this.condoid), CondominiumService.getBudgets(this.condoid), FundingService.getWorksFund(this.condoid)])
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    getWorks ({ budget }) {
      return budget ? this.budgets.find(({ _id }) => _id === budget)?.label : this.$t('funding.budget_none')
    },
    getChoices (name, values) {
      return values.map(value => ({ value, label: this.$t('funding.' + name + '_' + value) }))
    },
    getFields (type, { budget, same }) {
      const isLoan = type === 'loan'
      const isFund = type === 'worksfund'
      const text = (key, options) => ({ key, label: this.$t('funding.' + key), ...options })
      return [
        text('label', { required: true }),
        text('amount', { type: 'money', required: true, min: 0.01, max: isFund ? this.worksfund : undefined }),
        { key: 'date', label: this.$t('funding.date_' + type), type: 'date', required: true },
        text('budget', { type: 'select', required: !isLoan, hint: this.$t('funding.budget_' + (isLoan && !budget ? 'none' : 'help')), items: this.works.map(({ _id, label }) => ({ value: _id, label })) }),
        ...(isLoan
          ? [
              text('rate', { type: 'number', suffix: '%', step: 0.001 }),
              text('count', { type: 'number', step: 1, min: 1, required: true }),
              text('every', { type: 'select', required: true, items: this.getChoices('every', [1, 3, 6, 12]) }),
              text('firstdate', { type: 'date', required: true }),
              text('insurance', { type: 'money' })
            ]
          : isFund ? [] : [text('source', { type: 'select', required: true, items: this.getChoices('source', ['state', 'local']) })]),
        ...(budget ? [{ key: 'same', label: this.$t('funding.division') + ' : ' + this.$t('funding.division_budget').toLowerCase(), type: 'checkbox' }] : []),
        ...(budget && same ? [] : [{ key: 'division', type: 'division', condoid: this.condoid }])
      ]
    },
    add (type) {
      this.$refs.dialog.open({
        title: this.$t('funding.add_' + type),
        fields: values => this.getFields(type, values),
        values: { date: new Date().toISOString(), source: 'state', every: 1, same: true, budget: this.works.length === 1 ? this.works[0]._id : undefined, division: { type: 'fraction' } },
        save: ({ same, source, every, count, rate, firstdate, insurance, budget, division, ...values }) => FundingService.create(this.condoid, {
          type,
          ...values,
          budget: budget || undefined,
          division: budget && same ? this.works.find(({ _id }) => _id === budget).division : division,
          ...(type === 'loan' ? { every, count: Number(count), rate: Number(rate) || 0, firstdate, insurance: Number(insurance) || undefined } : type === 'subsidy' ? { source } : {})
        }),
        saved: () => this.refresh()
      })
    },
    receive ({ _id, type, label, expected, received, done, firstdate }) {
      const isFirst = type === 'loan' && received === 0 && !done
      this.$refs.dialog.open({
        title: this.$t('funding.receive') + ' - ' + label,
        fields: [
          { key: 'date', label: this.$t('funding.receive_date'), type: 'date', required: true },
          { key: 'amount', label: this.$t('funding.amount'), type: 'money', required: true, min: 0.01, max: expected },
          ...(isFirst ? [{ key: 'firstdate', label: this.$t('funding.firstdate'), type: 'date', required: true, hint: this.$t('funding.receive_firstdate') }] : [])
        ],
        values: { date: new Date().toISOString(), amount: expected, ...(isFirst && { firstdate }) },
        save: ({ date, amount, firstdate }) => FundingService.receive(this.condoid, _id, { date, amount: Number(amount), firstdate }),
        saved: () => this.refresh()
      })
    },
    confirm ({ _id, label }, action) {
      this.$refs.dialog.open({
        title: label, text: this.$t('funding.' + action + '_text'), confirm: true, save: () => FundingService[action](this.condoid, _id), saved: () => this.refresh()
      })
    }
  }
}
</script>

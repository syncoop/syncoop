<template>
  <div>
    <h4 class="text-title-large mb-2">{{ $t(income.owners ? 'sci.unfurnished.title' : 'sci.income.company') }}</h4>
    <table class="summary">
      <thead>
        <tr>
          <th>{{ $t('sci.income.line') }}</th><th></th>
          <th v-for="(property, index) in income.properties" :key="index" class="number">{{ property.label || $t('sci.income.unassigned') }}</th>
          <th class="number">{{ $t('sci.total') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="line in lines" :key="line" :class="{ strong: ['5', '16', '18'].includes(line) }">
          <td>{{ getFormLine(line, !!income.owners) }}</td><td>{{ $t('sci.income.line_' + line) }}</td>
          <td v-for="(property, index) in income.properties" :key="index" class="number">{{ formatAmount(property.lines[line]) }}</td>
          <td class="number">{{ formatAmount(income.total[line]) }}</td>
        </tr>
      </tbody>
    </table>

    <template v-if="income.commercial">
      <h4 class="text-title-large mt-6 mb-2">{{ $t('sci.furnished.commercial') }}</h4>
      <table class="summary">
        <tbody>
          <tr v-for="key in ['receipts', 'expenses', 'result']" :key="key" :class="{ strong: key === 'result' }"><td>{{ $t('sci.furnished.commercial_' + key) }}</td><td class="number">{{ formatAmount(income.commercial[key]) }}</td></tr>
        </tbody>
      </table>
      <p class="mt-2">{{ $t('sci.furnished.commercial_help') }}</p>
    </template>

    <OwnerIncome v-if="income.owners" :income="income" />
    <h4 v-if="!income.owners" class="text-title-large mt-6 mb-2">{{ $t('sci.associates') }}</h4>
    <table v-if="!income.owners" class="summary">
      <thead>
        <tr>
          <th>{{ $t('sci.associate') }}</th><th class="number">{{ $t('sci.right_usufruct') }}</th><th class="number">{{ $t('sci.right_bare') }}</th><th class="number">%</th>
          <th class="number">{{ $t('sci.income.gross') }} (111)</th><th class="number">{{ $t('sci.income.expenses') }} (112)</th><th class="number">{{ $t('sci.income.interests') }} (113)</th><th class="number">{{ $t('sci.income.result') }} (114)</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="associate in income.associates" :key="associate.associate">
          <td>{{ associate.name }}</td><td class="number">{{ associate.usufruct }}</td><td class="number">{{ associate.bare }}</td>
          <td class="number">{{ (Math.round(associate.quota * 10000) / 100).toLocaleString($i18n.locale) }}</td>
          <td class="number" v-for="key in ['gross', 'expenses', 'interests', 'result']" :key="key">{{ formatAmount(associate[key]) }}</td>
        </tr>
      </tbody>
    </table>
    <p v-if="!income.owners" class="mt-4">{{ $t('sci.income.notice') }}</p>
  </div>
</template>

<script>
import OwnerIncome from '@/components/sci/OwnerIncome.vue'
import { formatAmount } from '@/plugins/format'
import { getFormLine } from '@/utils/sci'

/** Property income of an SCI, with the numbers of the lines of the French forms 2072-S and 2044. */
export default {
  name: 'TaxSummary',
  components: {
    OwnerIncome
  },
  props: {
    income: { type: Object, required: true }
  },
  computed: {
    /** The totals, and the lines which are used. */
    lines () {
      return ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18'].filter(line => ['1', '5', '16', '17', '18'].includes(line) || this.income.total[line])
    }
  },
  methods: {
    formatAmount,
    getFormLine
  }
}
</script>
<style scoped>
.summary {
  width: 100%;
  border-collapse: collapse;
}
.summary th, .summary td {
  border-bottom: 1px solid #ddd;
  padding: 4px 8px;
  text-align: left;
}
.summary .number {
  text-align: right;
  white-space: nowrap;
}
.summary th.number {
  white-space: normal;
}
.strong td {
  font-weight: bold;
}
</style>

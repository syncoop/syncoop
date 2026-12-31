<template>
  <div>
    <div :data-tour="demoYear ? undefined : 'period'" class="d-flex flex-wrap ga-3 align-center mb-4">
      <v-select v-if="!demoYear" v-model="period" :items="options" :label="label('period')" density="compact" hide-details max-width="250" />
      <template v-if="period === 'custom'">
        <v-text-field v-model="start" type="date" min="2000-01-01" :max="today" :label="label('from')" density="compact" hide-details />
        <v-text-field v-model="end" type="date" :min="start" :max="today" :label="label('to')" density="compact" hide-details />
      </template>
      <span v-else>{{ formatDay(range.from) }} – {{ formatDay(range.to) }}</span>
    </div>
    <v-alert v-if="!valid" type="info">{{ label('invalid') }}</v-alert>
    <v-alert v-else-if="failed" type="warning">{{ $t('error.dataloading') }}</v-alert>
    <v-progress-linear v-else-if="!report" indeterminate />
    <template v-else>
      <v-row>
        <v-col v-for="key in keys" :key="key" cols="12" sm="6" md="3">
          <v-card height="100%" :variant="key === 'cash' ? 'tonal' : 'elevated'" :color="key === 'cash' ? 'primary' : undefined">
            <v-card-subtitle class="pt-4 text-wrap">{{ title(key) }}</v-card-subtitle>
            <v-card-title><MoneyValue :value="report.total[key]" nomark colored /></v-card-title>
            <v-card-text v-if="report.previous">{{ label('comparison') }} · <MoneyValue :value="report.previous[key]" nomark /></v-card-text>
          </v-card>
        </v-col>
      </v-row>
      <p v-if="report.previous" class="text-body-small mt-3">{{ label('comparison') }} · {{ formatDay(report.previousFrom) }} – {{ formatDay(report.previousTo) }}</p>
      <v-expansion-panels class="mt-4" variant="accordion">
        <v-expansion-panel v-if="report.months" :title="label('monthly')">
          <v-expansion-panel-text>
            <v-table density="compact">
              <thead><tr><th>{{ label('period') }}</th><th v-for="key in columns" :key="key" class="text-right">{{ title(key) }}</th></tr></thead>
              <tbody>
                <tr v-for="row in rows" :key="row.month">
                  <td>{{ row.month }}</td>
                  <td v-for="key in columns" :key="key" class="text-right text-no-wrap">
                    <MoneyValue :value="row[key]" nomark colored />
                    <v-progress-linear :model-value="Math.abs(row[key])" :max="maximum" :color="row[key] < 0 ? 'error' : 'primary'" />
                  </td>
                </tr>
              </tbody>
            </v-table>
          </v-expansion-panel-text>
        </v-expansion-panel>
        <v-expansion-panel v-if="Object.keys(report.categories || {}).length" :title="title('expenses')">
          <v-expansion-panel-text>
            <div v-for="(amount, key) in report.categories" :key="key" class="d-flex justify-space-between py-1">
              {{ $t('sci.category.' + key) }} <MoneyValue :value="amount" nomark />
            </div>
          </v-expansion-panel-text>
        </v-expansion-panel>
        <v-expansion-panel :title="$t('sci.profitability.title') + ' · ' + $t('sci.properties')">
          <v-expansion-panel-text><ProfitabilityTab :report="report" :building="building" /></v-expansion-panel-text>
        </v-expansion-panel>
      </v-expansion-panels>
    </template>
  </div>
</template>

<script>
import { demo } from '@/demo'
import sci, { getToday } from '@/utils/sci'
import MoneyValue from '@/components/MoneyValue.vue'
import ProfitabilityTab from './ProfitabilityTab.vue'

export default {
  name: 'InvestorPanel',
  props: { building: String },
  mixins: [sci],
  components: { MoneyValue, ProfitabilityTab },
  data () {
    const today = getToday()
    const date = new Date(today)
    const year = date.getUTCFullYear()
    const rolling = new Date(Date.UTC(year - 1, date.getUTCMonth(), date.getUTCDate() + 1)).toISOString().slice(0, 10)
    return {
      today, year, rolling, demoYear: demo.year, start: rolling, end: today, period: 'rolling',
      report: null, failed: false, request: 0,
      keys: ['rents', 'expenses', 'net', 'cash'], columns: ['rents', 'expenses', 'loans', 'cash']
    }
  },
  computed: {
    options () {
      return ['month', 'year', 'rolling', 'last', 'custom'].map(value => ({ value, title: this.label(value) }))
    },
    range () {
      if (this.demoYear || this.period === 'last') {
        const year = this.demoYear || this.year - 1
        return { from: year + '-01-01', to: year + '-12-31' }
      }
      if (this.period === 'custom') return { from: this.start, to: this.end }
      const starts = { month: this.today.slice(0, 7) + '-01', year: this.year + '-01-01', rolling: this.rolling }
      return { from: starts[this.period], to: this.today }
    },
    valid () {
      const { from, to } = this.range
      return this.demoYear || (from >= '2000-01-01' && from <= to && to <= this.today)
    },
    rows () {
      return Object.entries(this.report.months).map(([month, values]) => ({ month, ...values, cash: values.rents - values.expenses - values.loans }))
    },
    maximum () {
      return Math.max(1, ...this.rows.flatMap(row => this.columns.map(key => Math.abs(row[key]))))
    }
  },
  watch: {
    range: {
      immediate: true,
      async handler (range) {
        const request = ++this.request
        this.report = null
        this.failed = false
        if (!this.valid) return
        try {
          const report = this.demoYear ? await this.get('/profitability/' + this.demoYear) : await this.get('/performance', { ...range, building: this.building })
          if (request === this.request) this.report = report
        } catch {
          if (request === this.request) this.failed = true
        }
      }
    }
  },
  methods: {
    label (key) { return this.$t('sci.performance.' + key) },
    title (key) { return ['cash', 'loans'].includes(key) ? this.label(key) : this.$t('sci.profitability.' + key) }
  }
}
</script>

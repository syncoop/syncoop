<template>
  <div>
    <v-row>
      <v-col cols="12" md="6" v-for="{ key, columns, lines, total } in tables" :key="key" class="table">
        <StatementTable :title="$t('sci.accounts.' + key)" :columns="columns" :sections="[{ lines, total }]" />
      </v-col>
    </v-row>
    <p v-if="statements.forecast" class="mb-6 text-medium-emphasis">{{ $t('sci.accounts.forecast_help') }}</p>
    <FurnishedResult v-if="statements.fiscal && (statements.fiscal.micro || statements.fiscal.rents || statements.fiscal.taxable || statements.fiscal.deferred)" class="mb-6" :result="statements.fiscal" />
    <StatementTable :title="$t('sci.result')" :columns="resultColumns" :sections="[{ lines: results }]" />
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import StatementTable from '@/components/books/StatementTable.vue'
import FurnishedResult from '@/components/sci/FurnishedResult.vue'

/** Balance sheet and result of an SCI, with what is expected at the end of the current year. */
export default {
  name: 'SCIStatements',
  components: {
    FurnishedResult,
    StatementTable
  },
  props: {
    statements: { type: Object, required: true }
  },
  computed: {
    ...mapStores(useCondoStore),
    amountColumn () {
      return { key: 'amount', label: this.$t('books.amount') }
    },
    resultColumns () {
      return this.statements.forecast ? [{ key: 'amount', label: this.$t('books.today') }, { key: 'forecast', label: this.$t('books.forecast') }] : [this.amountColumn]
    },
    tables () {
      const { forecast, totals } = this.statements
      return ['assets', 'liabilities', 'expenses', 'income'].map(key => {
        const expected = forecast?.[key]
        const lines = this.statements[key].map(line => ({ ...line, label: line.result ? this.$t('sci.accounts.result') : line.code + ' ' + line.label }))
        return {
          key,
          columns: expected ? this.resultColumns : [this.amountColumn],
          lines: expected ? this.merge(lines, expected) : lines,
          total: { label: this.$t('sci.total'), amount: totals[key], ...(expected && { forecast: forecast.totals[key] }) }
        }
      })
    },
    results () {
      const { forecast, result, tax } = this.statements
      const getLine = (label, amount, expected) => ({ label: this.$t('sci.accounts.' + label), amount, forecast: expected })
      return [
        getLine('result', result, forecast?.result),
        ...(this.condoStore.properties.company?.regime === 'is' ? ['taxable', 'tax', 'losses'].map(key => getLine(key, tax[key], forecast?.tax[key])) : [])
      ]
    }
  },
  methods: {
    /** Some accounts are only expected. */
    merge (lines, expected) {
      const known = new Set(lines.map(({ code }) => code))
      return [
        ...lines.map(line => ({ ...line, forecast: expected.find(({ code }) => code === line.code)?.amount })),
        ...expected.filter(({ code }) => !known.has(code)).map(({ code, label, amount }) => ({ code, label: code + ' ' + label, forecast: amount }))
      ].sort((a, b) => a.code.localeCompare(b.code))
    }
  }
}
</script>
<style scoped>
.table {
  break-inside: avoid;
}
</style>

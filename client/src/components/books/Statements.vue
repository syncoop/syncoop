<template>
  <div class="annexes">
    <h2 class="text-title-large mb-2">1. {{ $t('books.situation') }}</h2>
    <StatementTable v-for="part in situation" :key="part.title" :title="part.title" :columns="yearColumns" :sections="part.sections" />

    <h2 class="text-title-large mb-2">2. {{ $t('books.management') }}</h2>
    <StatementTable v-for="part in management" :key="part.title" :title="part.title" :columns="managementColumns" :sections="part.sections" />
    <p v-if="hasForecast" class="mb-6 text-medium-emphasis">{{ $t('books.forecast_help') }}</p>

    <h2 class="text-title-large mb-2">3. {{ $t('books.keysplit') }}</h2>
    <StatementTable :title="$t('books.account')" :columns="budgetColumns" :sections="keysplit" />

    <h2 class="text-title-large mb-2">4. {{ $t('books.works') }}</h2>
    <StatementTable v-if="statements.works.lines.length > 0" :title="$t('books.work')" :columns="workColumns" :sections="getWorks(statements.works)" />
    <p v-else class="mb-6">{{ $t('books.nothing') }}</p>
    <WorksDetails :lines="statements.works.lines" :keys="statements.keys" annual />

    <h2 class="text-title-large mb-2">5. {{ $t('books.openworks') }}</h2>
    <StatementTable v-if="statements.openworks.lines.length > 0" :title="$t('books.work')" :columns="openColumns" :sections="getWorks(statements.openworks)" />
    <p v-else class="mb-6">{{ $t('books.nothing') }}</p>
    <WorksDetails :lines="statements.openworks.lines" :keys="statements.keys" />
  </div>
</template>

<script>
import StatementTable from './StatementTable.vue'
import WorksDetails from './WorksDetails.vue'

const getLine = line => ({ ...line, label: line.owner ? line.owner + ' (' + line.code + ')' : line.code + ' ' + line.label })

/** The five annexes of the decree about the accounts of the condominiums. */
export default {
  name: 'Statements',
  components: {
    StatementTable,
    WorksDetails
  },
  props: ['statements'],
  computed: {
    yearColumns () {
      return [
        { key: 'previous', label: this.statements.previous?.label || this.$t('books.previous') },
        { key: 'amount', label: this.statements.exercise.label }
      ]
    },
    budgetColumns () {
      const { year } = this.statements
      return [
        { key: 'previous', label: this.statements.previous?.approval === 'approved'
          ? this.$t('books.approved', { year: this.statements.previous.label })
          : this.statements.previous?.label || this.$t('books.previous') },
        { key: 'voted', label: this.$t('books.voted', { year }) },
        { key: 'actual', label: this.$t('books.actual', { year }) },
        { key: 'next', label: this.$t('books.voted', { year: year + 1 }) },
        { key: 'future', label: this.$t('books.tovote', { year: year + 2 }) }
      ]
    },
    /** Only during the year. */
    hasForecast () {
      return this.statements.management.current.balance.forecast !== undefined
    },
    managementColumns () {
      return this.hasForecast ? this.budgetColumns.toSpliced(3, 0, { key: 'forecast', label: this.$t('books.forecast') }) : this.budgetColumns
    },
    workColumns () {
      return ['voted', 'done', 'called', 'balance'].map(key => ({ key, label: this.$t('books.work_' + key) }))
    },
    openColumns () {
      return ['voted', 'paid', 'done', 'called', 'balance', 'expected'].map((key, index) => ({
        key, label: 'ABCDEF'[index] + ' · ' + this.$t('books.work_' + key)
      }))
    },
    situation () {
      const { totals, ...sides } = this.statements.situation
      const sum = (...names) => ({
        label: this.$t('books.total'),
        ...Object.fromEntries(['amount', 'previous'].map(field => [field, names.reduce((total, name) => total + totals[name][field], 0)]))
      })
      const getSection = side => ({ title: this.$t('books.' + side), lines: sides[side].map(getLine), total: { label: this.$t('books.subtotal'), ...totals[side] } })
      return [['assets', 'treasury', 'claims'], ['liabilities', 'funds', 'debts']].map(([name, ...names]) => ({
        title: this.$t('books.' + name),
        sections: [...names.map(getSection), { lines: [], total: sum(...names) }, ...(name === 'liabilities' && sides.loans.length > 0 ? [{ title: this.$t('cashbook.loans'), lines: sides.loans }] : [])]
      }))
    },
    management () {
      return ['current', 'works'].map(name => {
        const { expenses, income, balance } = this.statements.management[name]
        return {
          title: this.$t('books.' + name + '_operations'),
          sections: [
            { title: this.$t('books.expenses'), lines: expenses.lines.map(getLine), total: { label: this.$t('books.subtotal'), ...expenses.total } },
            { title: this.$t('books.income'), lines: income.lines.map(getLine), total: { label: this.$t('books.subtotal'), ...income.total } },
            { lines: [], total: { label: this.$t('books.result'), ...balance } }
          ]
        }
      })
    },
    keysplit () {
      const { groups, net, provisions, balance } = this.statements.keysplit
      return [
        ...groups.map(group => ({
          title: (group.label || this.$t('books.group_' + group.type)) + (group.nums ? ' (' + this.$t('books.estates', { list: group.nums.join(', ') }) + ')' : ''),
          lines: group.lines.map(line => {
            const row = getLine(line)
            // Products are deducted when computing the net charges by share key.
            if (line.nclass === 'income') {
              for (const { key } of this.budgetColumns) row[key] = -row[key]
            }
            return row
          }),
          total: { label: this.$t('books.net'), ...group.net }
        })),
        { lines: [], total: { label: this.$t('books.net_total'), ...net } },
        { lines: [], total: { label: this.$t('books.provisions'), ...provisions } },
        { lines: [], total: { label: this.$t('books.result'), ...balance } }
      ]
    }
  },
  methods: {
    getWorks ({ lines, total }) {
      return [{
        lines: lines.map(line => ({ ...line, label: line.label || this.$t('books.otherworks') })),
        total: { label: this.$t('books.total'), ...total }
      }]
    }
  }
}
</script>

<style scoped>
@media print {
  .annexes > h2:not(:first-child) {
    break-before: page;
  }
  .annexes > h2 {
    break-after: avoid;
  }
}
</style>

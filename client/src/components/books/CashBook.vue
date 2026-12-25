<template>
  <div>
    <StatementTable :title="$t('cashbook.title')" :columns="columns" :sections="lines" />
    <p v-if="book.lines.length === 0" class="mb-6">{{ $t('cashbook.empty') }}</p>
    <StatementTable v-if="book.groups.length > 0" :title="$t('cashbook.bynature')" :columns="columns.slice(1, 3)" :sections="[{ lines: groups }]" />
    <StatementTable :title="$t('cashbook.end')" :columns="[{ key: 'amount', label: $t('cashbook.amount') }]" :sections="end" />
  </div>
</template>

<script>
import StatementTable from './StatementTable.vue'

/** What was received and paid during a year, then what is still due. */
export default {
  name: 'CashBook',
  components: {
    StatementTable
  },
  props: ['book'],
  computed: {
    columns () {
      return [{ key: 'day', label: this.$t('cashbook.date'), text: true }, ...['in', 'out', 'balance'].map(key => ({ key, label: this.$t('cashbook.' + key) }))]
    },
    lines () {
      const { initial, balance, lines, totals } = this.book
      return [
        { lines: [], total: { label: this.$t('cashbook.initial'), balance: initial } },
        { lines: lines.map(line => ({ ...line, day: this.$date(line.date) })), total: { label: this.$t('cashbook.final'), ...totals, balance } }
      ]
    },
    groups () {
      return this.book.groups.map(group => ({ ...group, label: group.label || this.$t('cashbook.owners') }))
    },
    end () {
      return ['claims', 'debts', 'funds', 'loans'].map(name => ({
        title: this.$t('cashbook.' + name),
        lines: this.book[name].filter(({ amount }) => amount !== 0).map(({ label, owner, amount }) => ({ label: owner || label, amount })),
        total: { label: this.$t('sale.total'), amount: this.book[name].reduce((sum, { amount }) => sum + amount, 0) }
      })).filter(({ lines }) => lines.length > 0)
    }
  }
}
</script>

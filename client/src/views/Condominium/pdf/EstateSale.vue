<template>
  <div v-if="sale" id="estatesale" class="bg-white pa-6">
    <h1 class="text-headline-medium mb-1">{{ $t('sale.statement') }}</h1>
    <p class="mb-4">
      <strong>{{ condoStore.properties.name }}</strong><br />
      {{ $t('sale.estate', { num: estate.num }) }}<br />
      {{ $t('sale.sellers') }} : {{ sale.sellers.map(({ name }) => name).join(', ') }}<br />
      {{ $t('sale.date') }} : {{ $date(sale.date) }}
    </p>
    <p class="mb-6"><em>{{ $t('sale.approximate') }}</em></p>
    <StatementTable v-for="part in parts" :key="part.title" :title="part.title" :columns="columns" :sections="[{ lines: part.lines, total: part.total }]" />
    <p class="mb-6">{{ $t('sale.planned') }} {{ $t('sale.worksfund', { amount: formatAmount(sale.figures.worksfund) + ' ' + condoStore.locale.unit_money_acronym }) }}</p>
    <StatementTable v-if="sale.figures.years.length > 0" :title="$t('sale.annex')" :columns="yearColumns" :sections="[{ lines: sale.figures.years }]" />
    <h2 class="text-title-large mb-2">{{ $t('sale.litigation') }}</h2>
    <p class="mb-6 text-pre-line">{{ sale.litigation || $t('sale.no_litigation') }}</p>
    <p>{{ $t('sale.signature', { date: $date(sale.created || sale.date) }) }}</p>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import { formatAmount } from '@/plugins/format'
import StatementTable from '@/components/books/StatementTable.vue'
import CondominiumService from '@/services/CondominiumService'
import FundingService from '@/services/FundingService'
import UIService from '@/services/UIService'

/** Statement of the article 5 of the decree of March 17th, 1967. */
export default {
  name: 'EstateSalePDF',
  components: {
    StatementTable
  },
  data: () => ({
    sale: undefined,
    estate: undefined
  }),
  computed: {
    ...mapStores(useCondoStore),
    columns () {
      return [{ key: 'amount', label: this.$t('funding.amount') }]
    },
    yearColumns () {
      return ['budget', 'current', 'works'].map(key => ({ key, label: this.$t('sale.year_' + key) }))
    },
    parts () {
      const { due, overpaid, advances, future, loans } = this.sale.figures
      const { deferred, guarantee, accelerated } = this.sale
      const line = (key, amount) => ({ label: this.$t('sale.' + key), amount: amount || 0 })
      const getPart = (name, lines) => {
        const used = lines.filter(({ amount }) => amount !== 0)
        return { title: this.$t('sale.' + name), lines: used, total: { label: this.$t('sale.total'), amount: used.reduce((sum, { amount }) => sum + amount, 0) } }
      }
      return [
        getPart('part1', [
          ...Object.entries(due).map(([kind, amount]) => line('due_' + kind, amount)),
          line('deferred', deferred), line('guarantee', guarantee),
          ...loans.map(({ label, amount }) => ({ label: this.$t('sale.loan_remaining', { label }), amount }))
        ]),
        getPart('part2', [line('advances', advances), line('accelerated', accelerated), line('overpaid', overpaid)]),
        getPart('part3', [line('rebuild', advances), ...Object.entries(future).map(([kind, amount]) => line('future_' + kind, amount))])
      ]
    }
  },
  mounted: async function () {
    const { condoid, saleid } = this.$route.params
    try {
      const sale = await FundingService.getSale(condoid, saleid)
      this.estate = await CondominiumService.getEstate(condoid, sale.estate)
      this.sale = sale
    } catch (error) {
      UIService.showRestError(error)
    }
  },
  methods: {
    formatAmount
  }
}
</script>

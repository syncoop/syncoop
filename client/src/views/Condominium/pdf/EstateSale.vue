<template>
  <div v-if="sale" id="estatesale" class="bg-white pa-6">
    <h1 class="text-headline-medium mb-1">{{ $t('sale.kinds.' + sale.kind) }}</h1>
    <p class="mb-4">
      <strong>{{ condoStore.properties.name }}</strong><br />
      {{ $t('sale.estate', { num: sale.figures.lots?.map(row => row.num).join(', ') || estate.num }) }}<br />
      {{ $t('sale.sellers') }} : {{ sale.sellers.map(({ name }) => name).join(', ') }}<br />
      <template v-if="sale.kind !== 'opposition'">{{ $t('sale.date') }} : {{ $date(sale.date) }}</template>
      <template v-else>{{ $t('sale.received') }} : {{ $date(sale.received) }}</template>
    </p>
    <template v-if="sale.kind === 'opposition'">
      <p class="mb-4">{{ $t('sale.opposition_text') }}</p>
      <StatementTable :title="$t('sale.claim')" :columns="columns" :sections="[{ lines: claims, total: { label: $t('sale.total'), amount: sale.figures.amount } }]" />
      <h2 class="text-title-large mb-2">{{ $t('sale.reason') }}</h2>
      <p class="mb-6 text-pre-line">{{ sale.reason }}</p>
      <h2 class="text-title-large mb-2">{{ $t('sale.domicile') }}</h2>
      <p class="mb-6 text-pre-line">{{ sale.domicile }}</p>
      <p class="mb-6"><strong>{{ $t('sale.opposition_notice', { date: $date(sale.figures.deadline) }) }}</strong></p>
    </template>
    <template v-else-if="sale.kind === 'before'">
      <p class="mb-6"><em>{{ $t('sale.approximate') }}</em></p>
      <StatementTable :title="$t('sale.before_estate')" :columns="yearColumns" :sections="[{ lines: sale.figures.years }]" />
      <StatementTable :title="$t('sale.before_buyer')" :columns="columns" :sections="[{ lines: parts[2].lines, total: parts[2].total }]" />
      <p class="mb-6">{{ $t('sale.planned') }} {{ $t('sale.before_seller', { amount: money(parts[0].total.amount) }) }}</p>
      <StatementTable zeros :title="$t('sale.before_condominium', { date: $date(situation.closed ? situation.date : sale.date) })" :columns="columns" :sections="[{ lines: [getLine('before_unpaid', situation.unpaid), getLine('before_suppliers', situation.suppliers)] }]" />
      <p v-if="!situation.closed" class="mb-6">{{ $t('sale.before_open') }}</p>
      <StatementTable zeros :title="$t('sale.before_fund')" :columns="columns" :sections="[{ lines: [getLine('before_fund_share', sale.figures.worksfund), getLine('before_fund_last', sale.figures.lastfund)] }]" />
      <h2 class="text-title-large mb-2">{{ $t('sale.before_documents') }}</h2>
      <ul class="mb-4 pl-6"><li v-for="item in $t('sale.before_list').split('\n')" :key="item">{{ item }}</li></ul>
      <p class="mb-6">{{ $t('sale.before_note') }}</p>
    </template>
    <template v-else>
    <p class="mb-6"><em>{{ $t('sale.approximate') }}</em></p>
    <StatementTable v-for="part in parts" :key="part.title" :title="part.title" :columns="columns" :sections="[{ lines: part.lines, total: part.total }]" />
    <p class="mb-6">{{ $t('sale.planned') }} {{ $t('sale.worksfund', { amount: money(sale.figures.worksfund) }) }}</p>
    <StatementTable v-if="sale.figures.years.length > 0" :title="$t('sale.annex')" :columns="yearColumns" :sections="[{ lines: sale.figures.years }]" />
    <h2 class="text-title-large mb-2">{{ $t('sale.litigation') }}</h2>
    <p class="mb-6 text-pre-line">{{ sale.litigation || $t('sale.no_litigation') }}</p>
    </template>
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
    situation () {
      return this.sale.figures.condominium
    },
    claims () {
      return Object.entries(this.sale.claims || {}).filter(([, amount]) => amount > 0).map(([key, amount]) => this.getLine('claim_' + key, amount))
    },
    parts () {
      const { due, overpaid, advances, future, loans } = this.sale.figures
      const { deferred, guarantee, accelerated } = this.sale
      const line = this.getLine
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
    getLine (key, amount) {
      return { label: this.$t('sale.' + key), amount: amount || 0 }
    },
    money (amount) {
      return formatAmount(amount) + ' ' + this.condoStore.locale.unit_money_acronym
    }
  }
}
</script>

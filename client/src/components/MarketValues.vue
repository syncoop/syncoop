<template>
  <div class="my-4">
    <v-alert v-if="range" type="info" variant="tonal" class="mb-4">
      <strong>{{ t('range') }} · {{ money(range[0]) }} – {{ money(range[1]) }}</strong>
      <p>{{ t('rangeHelp') }}</p>
    </v-alert>
    <div v-if="index" class="mb-4">
      <h4>Notaires-INSEE <v-chip size="small">{{ t('fallback') }}</v-chip></h4>
      <p v-if="index.reason">{{ t(index.reason, index) }}</p>
      <p v-else class="text-title-medium">{{ money(index.estimate) }} ({{ index.percent }} %)</p>
      <a v-if="index.id" :href="'https://www.insee.fr/fr/statistiques/serie/' + index.id" target="_blank" rel="noopener noreferrer">
        {{ t(index.region) }} · {{ t(type) }} · {{ index.from }} → {{ index.to }}
      </a>
    </div>
    <div v-if="building" class="mb-4">
      <h4>{{ t('peers') }} <v-chip size="small">{{ t('local') }}</v-chip></h4>
      <p v-if="building.reason">{{ t(building.reason) }}</p>
      <template v-else>
        <p class="text-title-medium">{{ money(building.estimate) }}</p>
        <p>{{ building.from }} → {{ building.to }} · {{ money(building.median) }}/m² · {{ t('sales', building) }}</p>
      </template>
      <p class="text-body-small">{{ t('peerHelp') }}</p>
    </div>
    <div v-if="income">
      <h4>{{ t('income') }} <v-chip size="small">{{ t('scenario') }}</v-chip></h4>
      <p v-if="income.reason">{{ t(income.reason) }}</p>
      <template v-else>
        <p class="text-body-small mb-3">{{ t('incomeHelp', { date: income.date.slice(0, 10) }) }}</p>
        <div class="d-flex ga-2 flex-wrap">
          <v-text-field v-model="rent" inputmode="decimal" :label="t('annual')" suffix="€" density="compact" />
          <v-text-field v-model="rate" inputmode="decimal" :label="t('rate')" suffix="%" density="compact" />
        </div>
        <p v-if="scenario" class="text-title-medium">{{ money(scenario) }}</p>
        <p v-else>{{ t('enterRate') }}</p>
      </template>
    </div>
  </div>
</template>

<script>
const decimal = value => Number(String(value).replace(',', '.'))

export default {
  name: 'MarketValues',
  props: { building: Object, income: Object, index: Object, dvf: Object, type: String },
  data () {
    return { rent: this.income?.annual || '', rate: '' }
  },
  computed: {
    scenario () {
      const rate = decimal(this.rate)
      const rent = decimal(this.rent)
      return rate >= 0.01 && rate <= 100 && rent > 0 && rent <= 1e10 ? Math.round(rent * 100 / rate) : null
    },
    range () {
      const values = [this.dvf?.estimate || this.dvf?.benchmark, this.building?.estimate].filter(value => value > 0)
      if (!values.length && this.index?.estimate > 0) values.push(this.index.estimate)
      if (this.scenario > 0) values.push(this.scenario)
      return values.length >= 2 ? [Math.min(...values), Math.max(...values)] : null
    }
  },
  watch: {
    income (income) {
      this.rent = income?.annual || ''
      this.rate = ''
    }
  },
  methods: {
    t (key, values = {}) {
      return this.$t('sci.market.' + key, values)
    },
    money (amount) {
      return amount.toLocaleString(this.$i18n.locale, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
    }
  }
}
</script>

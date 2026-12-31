<template>
  <v-card>
    <div v-if="!report" class="pa-4"><v-select v-model="year" :items="years" :label="$t('sci.year')" density="compact" hide-details max-width="140" @update:model-value="refresh"></v-select></div>
    <v-table v-if="result?.properties.length > 0" density="compact">
      <thead><tr><th>{{ $t('sci.property') }}</th><th v-for="key in keys" :key="key" class="text-right">{{ $t('sci.profitability.' + key) }}</th></tr></thead>
      <tbody>
        <tr v-for="property in result.properties" :key="property.property">
          <td>{{ property.label }}</td>
          <td v-for="key in amounts" :key="key" class="text-right"><MoneyValue :value="property[key]" nomark :colored="key === 'cash'" /></td>
          <td v-for="key in rates" :key="key" class="text-right">{{ property[key] === undefined ? '-' : property[key].toLocaleString($i18n.locale) + ' %' }}</td>
        </tr>
        <tr>
          <td><strong>{{ $t('sci.total') }}</strong></td>
          <td v-for="key in amounts" :key="key" class="text-right"><strong><MoneyValue :value="result.total[key]" nomark /></strong></td>
          <td v-for="key in rates" :key="key"></td>
        </tr>
      </tbody>
    </v-table>
    <v-card-text>{{ $t(building ? 'sci.building.scope' : report ? 'sci.performance.help' : 'sci.profitability.help') }}</v-card-text>
  </v-card>
</template>

<script>
import { demo } from '@/demo'
import MoneyValue from '@/components/MoneyValue.vue'
import sci from '@/utils/sci'

const AMOUNTS = ['rents', 'expenses', 'net', 'interests', 'cash', 'invested']
const RATES = ['grossyield', 'netyield', 'occupancy']

export default {
  name: 'ProfitabilityTab',
  props: { report: Object, building: String },
  mixins: [sci],
  components: {
    MoneyValue
  },
  data: () => ({
    year: demo.year ?? new Date().getFullYear(),
    annual: undefined,
    amounts: AMOUNTS,
    rates: RATES,
    keys: [...AMOUNTS, ...RATES]
  }),
  computed: {
    result () { return this.report || this.annual },
    years () {
      if (demo.year) return [demo.year]
      const year = new Date().getFullYear()
      return Array.from({ length: 6 }, (_, index) => year - index)
    }
  },
  mounted: function () {
    if (!this.report) this.refresh()
  },
  methods: {
    async refresh () {
      try {
        this.annual = await this.get('/profitability/' + this.year)
      } catch (error) {
        this.showError(error)
      }
    }
  }
}
</script>

<template>
  <div>
    <div v-for="owner in income.owners" :key="owner.associate" class="mt-6">
      <h4 class="text-title-large mb-2">{{ $t('sci.unfurnished.owner', { name: owner.name }) }}</h4>
      <v-row>
        <v-col v-for="{ key, result, used } in getOptions(owner)" :key="key" cols="12" md="6">
          <v-card :variant="used ? 'outlined' : 'flat'" :color="used ? 'primary' : undefined">
            <v-card-text class="text-high-emphasis">
              <v-chip v-if="used" size="small" color="primary" class="mb-2">{{ $t('sci.furnished.used') }}</v-chip>
              <h5 class="text-title-medium mb-2">{{ $t('sci.unfurnished.' + key) }}</h5>
              <v-table density="compact">
                <tbody>
                  <tr v-for="line in getLines(result)" :key="line.key" :class="{ 'font-weight-bold': line.key === 'taxable' }"><td>{{ $t('sci.unfurnished.' + line.key, { rate: formatPercent(result.social.rate / 100) }) }}</td><td class="text-right"><MoneyValue :value="line.value" nomark /></td></tr>
                </tbody>
              </v-table>
              <p v-if="result.deficits.length > 0" class="text-medium-emphasis mt-2">{{ $t('sci.unfurnished.deficits', { list: result.deficits.map(({ year, amount }) => year + ' : ' + formatAmount(amount) + ' €').join(', ') }) }}</p>
            </v-card-text>
          </v-card>
        </v-col>
      </v-row>
    </div>
    <p class="text-medium-emphasis mt-4">{{ $t('sci.unfurnished.notice') }}</p>
  </div>
</template>

<script>
import MoneyValue from '@/components/MoneyValue.vue'
import { formatAmount, formatPercent } from '@/plugins/format'

/** Unfurnished rentals of each owner in their own name, with the flat rate or the real expenses. */
export default {
  name: 'OwnerIncome',
  components: {
    MoneyValue
  },
  props: {
    income: { type: Object, required: true }
  },
  methods: {
    formatAmount,
    formatPercent,
    getOptions ({ micro, real, used, allowed }) {
      return [{ key: 'micro', result: micro }, { key: 'real', result: real }].filter(({ key }) => allowed || key === 'real').map(option => ({ ...option, used: option.key === used }))
    },
    getLines ({ micro, gross, expenses, interests, allowance, profit, global, useddeficits, taxable, social }) {
      const always = ['gross', 'profit', 'taxable', 'social']
      return [
        ['gross', gross], ...(micro ? [['allowance', -allowance]] : [['expenses', -expenses], ['interests', -interests]]), ['profit', profit], ['useddeficits', -useddeficits], ['global', global], ['taxable', taxable], ['social', social.amount]
      ].filter(([key, value]) => value || always.includes(key)).map(([key, value]) => ({ key, value }))
    }
  }
}
</script>

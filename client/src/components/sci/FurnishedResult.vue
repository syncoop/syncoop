<template>
  <div>
    <h4 class="text-title-large mb-2">{{ $t(result.micro ? 'sci.furnished.micro_title' : 'sci.furnished.real_title') }}</h4>
    <v-table density="compact">
      <tbody>
        <tr v-for="{ key, value } in lines" :key="key" :class="{ 'font-weight-bold': key === 'taxable' }"><td>{{ $t('sci.furnished.' + key) }}</td><td class="text-right"><MoneyValue :value="value" nomark /></td></tr>
      </tbody>
    </v-table>
    <p v-if="result.deficits.length > 0" class="text-medium-emphasis mt-2">{{ $t('sci.furnished.deficits', { list: result.deficits.map(({ year, amount }) => year + ' : ' + formatAmount(amount) + ' €').join(', ') }) }}</p>
  </div>
</template>

<script>
import MoneyValue from '@/components/MoneyValue.vue'
import { formatAmount } from '@/plugins/format'

/** Tax result of an owner of furnished rentals, with the flat rate or the real expenses. */
export default {
  name: 'FurnishedResult',
  props: {
    result: { type: Object, required: true }
  },
  components: {
    MoneyValue
  },
  computed: {
    lines () {
      const { micro, receipts, rents, charges, others, depreciation, previousdeferred, limit, deducted, deferred, profit, usedlosses, taxable, allowance } = this.result
      const lines = micro
        ? [['long', receipts.long], ['classified', receipts.classified], ['tourism', receipts.tourism], ['allowance', -allowance], ['taxable', taxable], ['deferred', deferred]]
        : [
            ['rents', rents], ['charges', -charges], ['others', others], ['depreciation', depreciation], ['previousdeferred', previousdeferred], ['limit', limit], ['deducted', -deducted],
            ['profit', profit], ['usedlosses', -usedlosses], ['taxable', taxable], ['deferred', deferred]
          ]
      const always = micro ? ['long', 'allowance', 'taxable'] : ['rents', 'charges', 'depreciation', 'limit', 'deducted', 'profit', 'taxable', 'deferred']
      return lines.filter(([key, value]) => value || always.includes(key)).map(([key, value]) => ({ key, value }))
    }
  },
  methods: {
    formatAmount
  }
}
</script>

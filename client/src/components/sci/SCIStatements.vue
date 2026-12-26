<template>
  <div>
    <v-row>
      <v-col cols="12" md="6" v-for="key in ['income', 'expenses', 'assets', 'liabilities']" :key="key" class="table">
        <h4 class="text-title-large mb-2">{{ $t('sci.accounts.' + key) }}</h4>
        <v-table density="compact">
          <tbody>
            <tr v-for="line in statements[key]" :key="line.code">
              <td>{{ line.result ? '' : line.code }}</td><td>{{ line.result ? $t('sci.accounts.result') : line.label }}</td>
              <td class="text-right text-no-wrap"><MoneyValue :value="line.amount" nomark colored /></td>
            </tr>
            <tr><td></td><td><strong>{{ $t('sci.total') }}</strong></td><td class="text-right text-no-wrap"><strong><MoneyValue :value="statements.totals[key]" nomark /></strong></td></tr>
          </tbody>
        </v-table>
      </v-col>
    </v-row>
    <FurnishedResult v-if="statements.fiscal && (statements.fiscal.micro || statements.fiscal.rents || statements.fiscal.taxable || statements.fiscal.deferred)" class="mt-6" :result="statements.fiscal" />
    <v-table v-if="condoStore.properties.company?.regime === 'is'" density="compact" class="mt-6">
      <tbody>
        <tr><th>{{ $t('sci.accounts.taxable') }}</th><td class="text-right"><MoneyValue :value="statements.tax.taxable" nomark colored /></td></tr>
        <tr><th>{{ $t('sci.accounts.tax') }}</th><td class="text-right"><MoneyValue :value="statements.tax.tax" nomark /></td></tr>
        <tr v-if="statements.tax.losses > 0"><th>{{ $t('sci.accounts.losses') }}</th><td class="text-right"><MoneyValue :value="statements.tax.losses" nomark /></td></tr>
      </tbody>
    </v-table>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import MoneyValue from '@/components/MoneyValue.vue'
import FurnishedResult from '@/components/sci/FurnishedResult.vue'

/** Result and balance sheet of an SCI. */
export default {
  name: 'SCIStatements',
  components: {
    FurnishedResult,
    MoneyValue
  },
  props: {
    statements: { type: Object, required: true }
  },
  computed: {
    ...mapStores(useCondoStore)
  }
}
</script>
<style scoped>
.table {
  break-inside: avoid;
}
</style>

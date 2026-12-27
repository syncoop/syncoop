<template>
  <div v-if="call" id="receipt" class="bg-white pa-8">
    <h1 class="text-headline-large mb-6">{{ $t('sci.receipt') }}</h1>
    <v-row>
      <v-col>
        <strong>{{ getLessorName(condo) }}</strong>
        <template v-if="condo.company?.address"><br />{{ condo.company.address.street }}<br />{{ condo.company.address.postalcode }} {{ condo.company.address.city }}</template>
        <template v-if="condo.company?.siren"><br />SIREN {{ condo.company.siren }}</template>
      </v-col>
      <v-col>
        <strong>{{ tenant }}</strong>
        <template v-if="call.property?.address"><br />{{ call.property.address.street }}<br />{{ call.property.address.postalcode }} {{ call.property.address.city }}</template>
      </v-col>
    </v-row>
    <p class="mt-8">{{ $t('sci.receipt_text', { lessor: getLessorName(condo), tenant, amount: formatAmount(call.total) + ' €', from: formatDay(call.fromdate), to: formatDay(call.todate), property: call.property?.label }) }}</p>
    <v-table density="compact" class="my-6">
      <tbody>
        <tr><td>{{ $t('sci.rent') }}</td><td class="text-right">{{ formatAmount(call.rent) }} €</td></tr>
        <tr><td>{{ $t('sci.charges') }}</td><td class="text-right">{{ formatAmount(call.charges) }} €</td></tr>
        <tr v-if="call.vat"><td>{{ $t('sci.vat.title') }}</td><td class="text-right">{{ formatAmount(call.vat) }} €</td></tr>
        <tr><td><strong>{{ $t('sci.total') }}</strong></td><td class="text-right"><strong>{{ formatAmount(call.total) }} €</strong></td></tr>
        <tr v-if="call.aid"><td>{{ $t('sci.aid.receipt', { office: $t('sci.aid.' + (call.lease.office || 'caf')) }) }}</td><td class="text-right">{{ formatAmount(call.aid) }} €</td></tr>
        <tr v-if="call.lastpayment"><td>{{ $t('sci.receipt_date') }}</td><td class="text-right">{{ formatDay(call.lastpayment) }}</td></tr>
      </tbody>
    </v-table>
    <p>{{ $t('sci.receipt_made', { date: formatDay(today) }) }}</p>
    <p class="mt-8">{{ condo.company?.manager || getLessorName(condo) }}</p>
    <p class="mt-12 text-body-medium">{{ $t('sci.receipt_notice') }}</p>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import SCIService from '@/services/SCIService'
import UIService from '@/services/UIService'
import { formatAmount } from '@/plugins/format'
import { formatDay, getLessorName, getTenantName, getToday } from '@/utils/sci'

export default {
  name: 'RentReceipt',
  data: () => ({
    call: undefined,
    today: getToday()
  }),
  computed: {
    ...mapStores(useCondoStore),
    condo () {
      return this.condoStore.properties
    },
    tenant () {
      return getTenantName(this.call.lease)
    }
  },
  mounted: function () {
    SCIService.get(this.$route.params.condoid, '/call/' + this.$route.params.callid).then((call) => {
      this.call = call
    }, UIService.showRestError)
  },
  methods: {
    formatAmount,
    formatDay,
    getLessorName
  }
}
</script>

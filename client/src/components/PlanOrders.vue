<template>
  <v-table density="compact">
    <thead><tr><th>{{ $t('sci.date') }}</th><th v-if="operator">{{ $t('plan.customer') }}</th><th>{{ $t('plan.title') }}</th><th>{{ $t('online.transfer_label') }}</th><th>{{ $t('sci.state') }}</th><th>{{ $t('plan.period') }}</th><th class="text-right">{{ $t('sci.amount') }}</th><th v-if="$slots.default"></th></tr></thead>
    <tbody>
      <tr v-for="order in orders" :key="order._id">
        <td class="text-no-wrap">{{ formatDate(order.created) }}</td>
        <td v-if="operator">{{ order.condoname }}</td>
        <td>{{ order.name }}<div v-if="order.letters" class="text-medium-emphasis">{{ operator && order.state === 'paid' ? $t('plan.used', { used: order.used, total: order.letters, cost: formatAmount(order.cost) }) : $t('plan.letters_count', { count: order.letters }) }}</div><div v-if="order.signatures" class="text-medium-emphasis">{{ operator && order.state === 'paid' ? $t('plan.signatures_used', { used: order.signed, total: order.signatures }) : $t('plan.signatures_count', { count: order.signatures }) }}</div></td>
        <td>{{ order.reference }}<div v-if="order.invoice" class="text-medium-emphasis">{{ $t('einvoice.invoice') }} {{ order.invoice.number }}</div><div v-if="order.credit" class="text-medium-emphasis">{{ $t('einvoice.credit') }} {{ order.credit.number }}</div></td>
        <td>
          <v-chip size="small" :color="{ paid: 'success', waiting: 'orange-darken-4' }[order.state]">{{ $t('plan.states.' + order.state) }}</v-chip>
          <div v-if="order.error" class="text-error">{{ $te('error.codes.' + order.error) ? $t('error.codes.' + order.error) : order.error }}</div>
        </td>
        <td><template v-if="order.from">{{ formatDay(order.from) }} → {{ formatLastDay(order.to) }}</template></td>
        <td class="text-right text-no-wrap"><MoneyValue :value="order.total" nomark /></td>
        <td v-if="$slots.default" class="text-right text-no-wrap"><slot :order="order"></slot></td>
      </tr>
    </tbody>
  </v-table>
</template>

<script>
import MoneyValue from '@/components/MoneyValue.vue'
import { formatAmount, formatDate } from '@/plugins/format'
import { formatDay, formatLastDay } from '@/utils/sci'

/** Orders of the paid plan. The operator sees the ones of all its customers, with the actions in the slot. */
export default {
  name: 'PlanOrders',
  components: {
    MoneyValue
  },
  props: {
    orders: { type: Array, required: true },
    operator: Boolean
  },
  methods: {
    formatAmount,
    formatDate,
    formatDay,
    formatLastDay
  }
}
</script>

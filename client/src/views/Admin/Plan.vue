<template>
  <div class="w-100">
    <h3 class="text-headline-large mb-5">{{ $t('ops.subscriptions') }}</h3>
    <Usage subscription class="mb-6" />
    <h4 class="text-title-large mb-2">{{ $t('plan.title') }}</h4>
    <p class="mb-4">{{ $t('plan.operator_help') }}</p>
    <v-card v-if="orders">
      <PlanOrders v-if="orders.length > 0" :orders="orders" operator>
        <template v-slot="{ order }">
          <v-btn v-if="order.state === 'waiting'" size="small" variant="text" color="primary" @click="receive(order)">{{ $t('plan.receive') }}</v-btn>
          <v-btn v-if="order.invoice" icon="mdi-download" size="small" variant="text" :title="$t('einvoice.invoice')" @click="download(order, 'invoice')"></v-btn>
          <v-btn v-if="order.credit" icon="mdi-file-undo" size="small" variant="text" :title="$t('einvoice.credit')" @click="download(order, 'credit')"></v-btn>
          <v-btn v-if="order.state === 'paid' && order.method === 'transfer'" icon="mdi-cash-refund" size="small" variant="text" :title="$t('plan.refund')" @click="refund(order)"></v-btn>
        </template>
      </PlanOrders>
      <v-card-text v-else>{{ $t('plan.empty') }}</v-card-text>
    </v-card>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import Usage from './Usage.vue'
import FormDialog from '@/components/FormDialog.vue'
import PlanOrders from '@/components/PlanOrders.vue'
import ConnectorService from '@/services/ConnectorService'
import UIService from '@/services/UIService'
import { getToday } from '@/utils/sci'

/** For the operator of the service: who ordered the plan, and which transfers arrived. */
export default {
  name: 'AdminPlan',
  components: {
    Usage,
    FormDialog,
    PlanOrders
  },
  data: () => ({
    orders: undefined
  }),
  mounted: function () {
    this.refresh()
  },
  methods: {
    async refresh () {
      try {
        this.orders = await ConnectorService.callOperator('get', '/orders')
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    receive ({ _id, reference, condoname }) {
      this.$refs.dialog.open({
        title: this.$t('plan.receive'), text: this.$t('plan.receive_text', { reference, name: condoname }), values: { date: getToday() }, fields: [{ key: 'date', type: 'date', required: true, label: this.$t('sci.date') }],
        save: ({ date }) => ConnectorService.callOperator('put', '/order/' + _id + '/receive', { date }), saved: () => this.refresh()
      })
    },
    refund ({ _id, reference }) {
      this.$refs.dialog.open({
        title: this.$t('plan.refund'), text: this.$t('plan.refund_text', { reference }), confirm: true, save: () => ConnectorService.callOperator('put', '/order/' + _id + '/refund'), saved: () => this.refresh()
      })
    },
    async download (order, type) {
      try {
        await ConnectorService.saveInvoice(order, type)
      } catch (error) {
        UIService.showRestError(error)
      }
    }
  }
}
</script>

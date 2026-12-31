<template>
  <div class="w-100">
    <v-alert v-if="invalid" type="warning" color="orange-darken-4" variant="tonal">{{ $t('error.codes.link_invalid') }}</v-alert>
    <v-card v-if="page">
      <v-card-title class="text-wrap">{{ page.name }}</v-card-title>
      <v-card-subtitle class="text-wrap">{{ page.label }}</v-card-subtitle>
      <v-card-text>
        <v-alert v-if="result" :type="result.type" variant="tonal" class="mb-4">{{ $t('online.result.' + result.key) }}</v-alert>
        <p class="text-title-large mb-4">{{ $t('online.due', { amount: formatAmount(page.due) }) }}</p>
        <p v-if="page.pending > 0" class="mb-4">{{ $t('online.pending', { amount: formatAmount(page.pending) }) }}</p>
        <template v-if="page.payable > 0">
          <template v-if="page.iban">
            <h4 class="text-title-medium">{{ $t('online.transfer') }}</h4>
            <p>{{ $t('online.transfer_help') }}</p>
            <p class="my-2">{{ $t('online.beneficiary') }}: <strong>{{ page.name }}</strong><br />IBAN: <strong>{{ page.iban.replace(/(.{4})/g, '$1 ').trim() }}</strong><template v-if="page.bic"><br />BIC: <strong>{{ page.bic }}</strong></template><br />{{ $t('online.transfer_label') }}: <strong>{{ page.label }}</strong></p>
          </template>
          <v-form v-if="page.providers.length > 0" class="mt-6" @submit.prevent>
            <h4 class="text-title-medium mb-2">{{ $t('online.card') }}</h4>
            <v-text-field v-model="amount" type="number" step="0.01" :min="1" :max="page.payable" :label="$t('sci.amount')" suffix="€" :disabled="sending" class="amount"></v-text-field>
            <v-btn v-for="provider in page.providers" :key="provider.provider" class="mr-2 mb-2" color="primary" :disabled="sending || !(Number(amount) > 0)" @click="pay(provider)">{{ $t('online.with', { name: provider.name }) }}{{ provider.test ? ' (' + $t('connector.test') + ')' : '' }}</v-btn>
            <p v-if="page.providers.some(({ test }) => test)" class="text-orange-darken-4">{{ $t('online.test') }}</p>
            <p class="text-medium-emphasis">{{ $t('online.secure') }}</p>
          </v-form>
          <p v-else-if="!page.iban">{{ $t('online.contact') }}</p>
        </template>
        <v-progress-linear v-if="sending" indeterminate color="primary" class="mt-2"></v-progress-linear>
        <template v-if="page.payments.length > 0">
          <h4 class="text-title-medium mt-6">{{ $t('online.payments') }}</h4>
          <v-table density="compact"><tbody>
            <tr v-for="payment in page.payments" :key="payment._id">
              <td>{{ formatDay(payment.date) }}</td><td>{{ $t('online.states.' + payment.state) }}{{ payment.test ? ' (' + $t('connector.test') + ')' : '' }}<template v-if="payment.refunded"> - {{ $t('online.refunded', { amount: formatAmount(payment.refunded) }) }}</template></td>
              <td class="text-right">{{ formatAmount(payment.amount) }} €</td>
            </tr>
          </tbody></v-table>
        </template>
      </v-card-text>
    </v-card>
  </div>
</template>

<script>
import ConnectorService from '@/services/ConnectorService'
import UIService from '@/services/UIService'
import { formatAmount } from '@/plugins/format'
import { formatDay } from '@/utils/sci'

/** Page of somebody who pays a call for funds or a rent, without account. */
export default {
  name: 'PayPage',
  data: () => ({
    page: undefined,
    invalid: false,
    sending: false,
    amount: undefined,
    result: undefined
  }),
  computed: {
    token () {
      return this.$route.params.token
    }
  },
  mounted: async function () {
    await this.check()
    await this.refresh()
  },
  methods: {
    formatAmount,
    formatDay,
    async refresh () {
      try {
        this.page = await ConnectorService.callPay(this.token)
        this.amount = this.page.payable
      } catch (error) {
        this.invalid = error?.data?.code === 'link_invalid'
        if (!this.invalid) {
          UIService.showRestError(error)
        }
      }
    },
    /** Back from the page of the provider: ask whether it is really paid. */
    async check () {
      const { payment } = this.$route.query
      if (!payment) {
        return
      }
      this.sending = true
      try {
        const { state } = await ConnectorService.callPay(this.token, 'post', '/check', { payment })
        const key = { paid: 'paid', pending: 'pending', created: 'canceled', canceled: 'canceled', expired: 'canceled' }[state] || 'failed'
        this.result = { key, type: { paid: 'success', failed: 'error' }[key] || 'info' }
      } catch {
        this.result = { key: 'later', type: 'info' }
      } finally {
        this.sending = false
      }
    },
    async pay ({ provider }) {
      this.sending = true
      try {
        const { url } = await ConnectorService.callPay(this.token, 'post', '/start', { provider, amount: Number(this.amount), language: this.$i18n.locale })
        window.location.assign(url)
      } catch (error) {
        UIService.showRestError(error)
        this.sending = false
      }
    }
  }
}
</script>
<style scoped>
.amount {
  max-width: 250px;
}
</style>

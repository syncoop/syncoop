<template>
  <div>
    <h3 class="text-headline-large mb-5">{{ $t('online.title') }}</h3>
    <p class="mb-4">{{ $t('online.help') }}</p>
    <v-tabs v-if="online || payments.length > 0" v-model="tab">
      <v-tab value="links">{{ $t('online.links') }}</v-tab>
      <v-tab value="payments">{{ $t('online.payments') }}</v-tab>
      <v-tab v-if="canWrite && online" value="accounts">{{ $t('connector.accounts') }}</v-tab>
    </v-tabs>
    <v-card v-if="tab === 'payments'" class="mt-4">
      <v-table v-if="payments.length > 0" density="compact">
        <thead><tr><th>{{ $t('sci.date') }}</th><th>{{ $t('online.payer') }}</th><th>{{ $t('online.provider') }}</th><th>{{ $t('sci.state') }}</th><th class="text-right">{{ $t('sci.amount') }}</th><th class="text-right">{{ $t('online.fee') }}</th><th></th></tr></thead>
        <tbody>
          <tr v-for="payment in payments" :key="payment._id">
            <td class="text-no-wrap">{{ formatDay(payment.date || payment.created) }}</td>
            <td>{{ payment.label }}</td>
            <td>{{ names[payment.provider] }}</td>
            <td>
              <v-chip size="small" :color="{ paid: 'success', failed: 'error' }[payment.state]">{{ $t('online.states.' + payment.state) }}</v-chip> <v-chip v-if="payment.test" size="small" color="orange-darken-4">{{ $t('connector.test') }}</v-chip>
              <div v-if="payment.refunded">{{ $t('online.refunded', { amount: formatAmount(payment.refunded) }) }}</div>
              <div v-if="payment.error" class="text-error">{{ $te('error.codes.' + payment.error) ? $t('error.codes.' + payment.error) : payment.error }}</div>
              <div v-if="payment.reason" class="text-medium-emphasis">{{ payment.reason }}</div>
            </td>
            <td class="text-right text-no-wrap"><MoneyValue :value="payment.amount" nomark /></td>
            <td class="text-right text-no-wrap"><MoneyValue v-if="payment.fee !== undefined" :value="payment.fee" nomark /><template v-else-if="payment.state === 'paid'">?</template></td>
            <td class="text-right"><v-btn v-if="canWrite && ['created', 'pending', 'paid'].includes(payment.state)" icon="mdi-refresh" size="small" variant="text" :title="$t('mail.refresh')" :disabled="sending" @click="run(() => call('put', '/' + payment._id + '/refresh'))"></v-btn></td>
          </tr>
        </tbody>
      </v-table>
      <v-card-text v-else>{{ $t('online.empty') }}</v-card-text>
      <v-card-text class="text-medium-emphasis">{{ $t('online.books_help') }}</v-card-text>
    </v-card>
    <v-card v-else-if="tab === 'links'" class="mt-4">
      <v-card-text>{{ $t('online.links_help') }}<template v-if="online"> {{ $t('online.links_online') }}</template></v-card-text>
      <v-table v-if="links.length > 0" density="compact">
        <thead><tr><th>{{ $t('online.payer') }}</th><th class="text-right">{{ $t('debits.due') }}</th><th></th></tr></thead>
        <tbody>
          <tr v-for="link in links" :key="link.target">
            <td>{{ link.label }}</td><td class="text-right"><MoneyValue :value="link.due" nomark /></td>
            <td class="text-right text-no-wrap">
              <v-btn icon="mdi-content-copy" size="small" variant="text" :title="$t('online.copy')" @click="copy(link)"></v-btn>
              <v-btn icon="mdi-open-in-new" size="small" variant="text" :title="$t('online.open')" :href="getLink(link)" target="_blank"></v-btn>
            </td>
          </tr>
        </tbody>
      </v-table>
      <v-snackbar v-model="copied">{{ $t('online.copied') }}</v-snackbar>
    </v-card>
    <ConnectorAccounts v-else-if="canWrite" :condoid="condoid" kind="online" @change="refresh" />
  </div>
</template>

<script>
import ConnectorAccounts from '@/components/ConnectorAccounts.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import ConnectorService from '@/services/ConnectorService'
import { formatAmount } from '@/plugins/format'
import sci from '@/utils/sci'

export default {
  name: 'PaymentsPage',
  mixins: [sci],
  components: {
    ConnectorAccounts,
    MoneyValue
  },
  data: () => ({
    tab: 'links',
    online: false,
    payments: [],
    links: [],
    copied: false,
    names: { stripe: 'Stripe', mollie: 'Mollie', paypal: 'PayPal' }
  }),
  mounted: function () {
    this.refresh()
  },
  methods: {
    formatAmount,
    call (method, path = '', data = undefined) {
      return ConnectorService.call(this.condoid, method, '/payments' + path, data)
    },
    async refresh () {
      try {
        const [payments, links, { online }] = await Promise.all([this.call('get'), this.call('get', '/links'), this.call('get', '/options')])
        Object.assign(this, { payments, links, online })
      } catch (error) {
        this.showError(error)
      }
    },
    getLink ({ token }) {
      return window.location.origin + '/pay/' + token
    },
    async copy (link) {
      try {
        await navigator.clipboard.writeText(this.getLink(link))
        this.copied = true
      } catch {
        // Not allowed by the browser: the link can still be selected
        window.prompt(this.$t('online.copy'), this.getLink(link))
      }
    }
  }
}
</script>

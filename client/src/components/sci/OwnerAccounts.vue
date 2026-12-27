<template>
  <v-card v-if="data && data.accounts.length > 1" class="mt-6">
    <v-card-title>{{ $t('sci.joint.title') }}</v-card-title>
    <v-card-text>
      <p class="text-medium-emphasis mb-4">{{ $t('sci.joint.help') }}</p>
      <v-table density="compact">
        <thead><tr><th>{{ $t('sci.associate') }}</th><th class="text-right">%</th><th v-for="key in ['given', 'taken', 'balance']" :key="key" class="text-right">{{ $t('sci.joint.' + key) }}</th></tr></thead>
        <tbody>
          <tr v-for="account in data.accounts" :key="account.associate">
            <td>{{ account.name }}</td><td class="text-right">{{ formatPercent(account.quota) }}</td>
            <td class="text-right"><MoneyValue :value="account.given" nomark /></td><td class="text-right"><MoneyValue :value="account.taken" nomark /></td>
            <td class="text-right"><MoneyValue :value="account.balance" colored /></td>
          </tr>
        </tbody>
      </v-table>
      <p v-if="data.transfers.length === 0" class="mt-4">{{ $t('sci.joint.even') }}</p>
      <div v-for="transfer in data.transfers" :key="transfer.from + transfer.to" class="d-flex flex-wrap align-center ga-4 mt-4">
        <span>{{ $t('sci.joint.owes', describe(transfer)) }}</span>
        <v-btn v-if="canWrite" size="small" variant="tonal" color="primary" @click="settle(transfer)">{{ $t('sci.joint.settle') }}</v-btn>
      </div>
      <p class="text-medium-emphasis mt-4">{{ $t('sci.joint.group') }}</p>
    </v-card-text>
    <FormDialog ref="dialog" />
  </v-card>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import SCIService from '@/services/SCIService'
import { formatAmount, formatPercent } from '@/plugins/format'
import sci, { getToday } from '@/utils/sci'

/** What the owners of a joint ownership owe to each other. */
export default {
  name: 'OwnerAccounts',
  mixins: [sci],
  components: {
    FormDialog,
    MoneyValue
  },
  data: () => ({
    data: undefined
  }),
  mounted: function () {
    this.refresh()
  },
  methods: {
    formatPercent,
    async refresh () {
      try {
        this.data = await this.get('/owneraccounts')
      } catch (error) {
        this.showError(error)
      }
    },
    describe ({ from, to, amount }) {
      const find = person => this.data.accounts.find(({ associate }) => associate === person)?.name
      return { from: find(from), to: find(to), amount: formatAmount(amount) + ' €' }
    },
    settle (transfer) {
      this.openForm({
        title: this.$t('sci.joint.settle'), text: this.$t('sci.joint.settle_text', this.describe(transfer)),
        fields: [{ key: 'date', label: this.$t('sci.date'), type: 'date', required: true }, { key: 'amount', label: this.$t('sci.amount'), type: 'money', required: true }],
        values: { date: getToday(), amount: transfer.amount },
        // Given by one of them, and received by the other one instead of the bank account
        save: ({ date, amount }) => SCIService.post(this.condoid, '/operation', { category: 'owner_in', label: this.$t('sci.joint.settle_label'), date, amount, associate: transfer.from, paidby: transfer.to })
      })
    }
  }
}
</script>

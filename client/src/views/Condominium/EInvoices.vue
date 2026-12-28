<template>
  <div>
    <h3 class="text-headline-large mb-5">{{ $t('einvoice.title') }}</h3>
    <p class="mb-4">{{ $t(hoaid ? 'einvoice.fee.help' : condoStore.isSCI ? 'einvoice.help_sci' : 'einvoice.help') }}</p>
    <v-tabs v-model="tab">
      <v-tab value="in">{{ $t('einvoice.received') }}</v-tab>
      <v-tab v-if="hoaid || condoStore.isSCI" value="out">{{ $t('einvoice.sent') }}</v-tab>
      <v-tab v-if="canWrite" value="accounts">{{ $t('connector.accounts') }}</v-tab>
    </v-tabs>
    <v-card v-if="tab !== 'accounts'" class="mt-4">
      <v-btn v-if="hoaid && tab === 'out' && connected" class="ma-3" color="primary" :disabled="sending" @click="fee">{{ $t('einvoice.fee.new') }}</v-btn>
      <v-table v-if="list.length > 0" density="compact">
        <thead><tr><th>{{ $t('sci.date') }}</th><th>{{ $t(tab === 'in' ? 'einvoice.supplier' : 'einvoice.customer') }}</th><th>{{ $t('mail.number') }}</th><th class="text-right">{{ $t('sci.amount') }}</th><th>{{ $t('sci.state') }}</th><th></th></tr></thead>
        <tbody>
          <tr v-for="invoice in list" :key="invoice._id">
            <td class="text-no-wrap">{{ formatDay(invoice.date) }}</td>
            <td>{{ invoice.partner.name }}<div v-if="invoice.partner.siren" class="text-medium-emphasis">{{ invoice.partner.siren }}</div></td>
            <td>{{ invoice.number }}<div v-if="invoice.credit">{{ $t('einvoice.credit') }}</div></td>
            <td class="text-right text-no-wrap"><MoneyValue :value="invoice.total" nomark /><div v-if="invoice.collected > 0" class="text-medium-emphasis">{{ $t('einvoice.collected', { amount: formatAmount(invoice.collected) }) }}</div></td>
            <td>
              <v-chip size="small" :color="getColor(invoice)">{{ $t('einvoice.states.' + invoice.state) }}</v-chip> <v-chip v-if="invoice.test" size="small" color="orange-darken-4">{{ $t('connector.test') }}</v-chip>
              <div v-if="invoice.duedate && invoice.state === 'received'">{{ $t('einvoice.until', { date: formatDay(invoice.duedate) }) }}</div>
              <div v-if="invoice.error" class="text-error">{{ $te('error.codes.' + invoice.error) ? $t('error.codes.' + invoice.error) : invoice.error }}</div>
              <div v-if="invoice.reason && isWrong(invoice)" class="text-error">{{ invoice.reason }}</div>
            </td>
            <td class="text-right text-no-wrap">
              <v-btn v-if="invoice.reference" icon="mdi-download" size="small" variant="text" :title="$t('einvoice.read')" :disabled="sending" @click="read(invoice)"></v-btn>
              <template v-if="canWrite && invoice.state === 'received'">
                <v-btn v-if="!hoaid" icon="mdi-check" size="small" variant="text" color="success" :title="$t('einvoice.record')" :disabled="sending" @click="record(invoice)"></v-btn>
                <v-btn icon="mdi-close" size="small" variant="text" color="error" :title="$t('einvoice.refuse')" :disabled="sending" @click="refuse(invoice)"></v-btn>
              </template>
            </td>
          </tr>
        </tbody>
      </v-table>
      <v-card-text v-else>{{ $t('einvoice.empty') }}</v-card-text>
      <v-card-actions v-if="canWrite && connected"><v-btn color="primary" variant="text" :disabled="sending" @click="run(() => call('post', '/read'))">{{ $t('einvoice.ask') }}</v-btn></v-card-actions>
    </v-card>
    <ConnectorAccounts v-else-if="canWrite" :condoid="condoid" :hoaid="hoaid" kind="einvoice" @change="refresh" />
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import ConnectorAccounts from '@/components/ConnectorAccounts.vue'
import FormDialog from '@/components/FormDialog.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import CondominiumService from '@/services/CondominiumService'
import ConnectorService from '@/services/ConnectorService'
import ExpenseService from '@/services/ExpenseService'
import { formatAmount } from '@/plugins/format'
import { getOperationFields, getOperationValues } from '@/utils/operation'
import SCIService from '@/services/SCIService'
import sci from '@/utils/sci'

// Accepted by the French platforms
const REFUSALS = ['TX_TVA_ERR', 'MONTANTTOTAL_ERR', 'CALCUL_ERR', 'NON_CONFORME', 'DOUBLON', 'DEST_ERR', 'TRANSAC_INC', 'EMMET_INC', 'CONTRAT_TERM', 'DOUBLE_FACT', 'CMD_ERR', 'ADR_ERR', 'REF_CT_ABSENT']
// What a received invoice can be, with the other fields of an operation
const GIVEN = ['date', 'amount', 'vat', 'document', 'note']

export default {
  name: 'EInvoicesPage',
  mixins: [sci],
  props: { hoaid: String },
  components: {
    ConnectorAccounts,
    FormDialog,
    MoneyValue
  },
  data: () => ({
    tab: 'in',
    invoices: [],
    connected: false
  }),
  computed: {
    canWrite () {
      return !!this.hoaid || this.condoStore.hasWritePermission
    },
    list () {
      return this.invoices.filter(({ direction }) => direction === this.tab)
    }
  },
  watch: {
    '$route.query.tab': {
      handler (tab) {
        this.tab = tab === 'out' ? 'out' : 'in'
      },
      immediate: true
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    formatAmount,
    call (method, path = '', data = undefined) {
      if (this.hoaid) return ConnectorService.callOrganisation(this.hoaid, method, '/einvoices' + path, data)
      return ConnectorService.call(this.condoid, method, '/einvoices' + path, data)
    },
    async refresh () {
      try {
        const [invoices, accounts] = await Promise.all([this.call('get'), this.call('get', '/accounts')])
        Object.assign(this, { invoices, connected: accounts.some(({ connected, broken }) => connected && !broken) })
      } catch (error) {
        this.showError(error)
      }
    },
    isWrong ({ state }) {
      return ['refused', 'rejected', 'failed', 'disputed'].includes(state)
    },
    getColor (invoice) {
      return this.isWrong(invoice) ? 'error' : { accepted: 'success', recorded: 'success', received: 'primary' }[invoice.state]
    },
    async read ({ _id, number }) {
      this.sending = true
      try {
        await ConnectorService.save(this.condoid, '/einvoices/' + _id + '/file', this.$t('einvoice.invoice') + ' ' + number.replace(/[\\/:*?"<>|]/g, '-') + '.pdf', 'application/pdf', this.hoaid)
      } catch (error) {
        this.showError(error)
      } finally {
        this.sending = false
      }
    },
    async getLists () {
      if (this.condoStore.isSCI) {
        const [categories, properties, keys] = await Promise.all([this.get('/categories'), this.get('/properties'), SCIService.getShareKeys(this.condoid)])
        // The ones which are an invoice of a supplier
        return { categories: categories.filter(({ sign, needs }) => sign < 0 && (!needs || needs === 'property')), properties, keys }
      }
      const [categories, budgets] = await Promise.all([ExpenseService.getCategories(this.condoStore.locale.region), CondominiumService.getBudgets(this.condoid)])
      return { categories, budgets: budgets.filter(({ finished }) => !finished) }
    },
    async record (invoice) {
      let lists
      try {
        lists = await this.getLists()
      } catch (error) {
        this.showError(error)
        return
      }
      const toItems = list => list.map(({ _id, label }) => ({ value: _id, label }))
      this.openForm({
        title: this.$t('einvoice.record'),
        text: invoice.partner.name + ' - ' + invoice.number + '\n' + formatAmount(invoice.total) + ' €\n' + this.$t(invoice.credit ? 'error.codes.einvoice_credit' : 'einvoice.record_help'),
        values: { only: invoice.credit, label: invoice.partner.name + ' - ' + invoice.number, division: { type: 'fraction' } },
        fields: values => [
          { key: 'only', type: 'checkbox', label: this.$t('einvoice.only'), hint: this.$t('einvoice.only_help') },
          ...(values.only ? [] : (this.condoStore.isSCI ? getOperationFields(this.$t, lists, values).filter(({ key }) => !GIVEN.includes(key)) : [
            { key: 'category', label: this.$t('sci.category.title'), type: 'select', required: true, items: toItems(lists.categories) },
            { key: 'label', label: this.$t('sci.label'), required: true },
            { key: 'budget', label: this.$t('budget.title'), type: 'select', items: toItems(lists.budgets) },
            { key: 'division', type: 'division', condoid: this.condoid }
          ]))
        ],
        save: ({ only, category, label, budget, division, ...values }) => {
          const { property, key, recoverable } = this.condoStore.isSCI && !only ? getOperationValues(this.$t, lists, { category, label, ...values }) : {}
          return this.call('post', '/' + invoice._id + '/record', only ? {} : { values: this.condoStore.isSCI ? { category, label, property, key, recoverable } : { category, label, budget: budget || undefined, division } })
        }
      })
    },
    fee () {
      this.openForm({
        title: this.$t('einvoice.fee.new'), text: this.$t('einvoice.fee.confirm'), button: this.$t('einvoice.fee.send'),
        values: { label: 'Honoraires de syndic', address: { country: 'FR' } },
        fields: ['number', 'name', 'siren', 'address', 'label', 'from', 'to', 'duedate', 'amount', 'rate'].map(key => ({
          key, label: this.$t('einvoice.fee.' + key), required: true,
          type: ({ address: 'address', from: 'date', to: 'date', duedate: 'date', amount: 'money', rate: 'number' })[key] || 'text'
        })),
        save: values => this.call('post', '/fees', values)
      })
    },
    refuse (invoice) {
      this.openForm({
        title: this.$t('einvoice.refuse'), text: this.$t('einvoice.refuse_help'),
        fields: [
          { key: 'code', label: this.$t('einvoice.reason'), type: 'select', required: true, items: REFUSALS.map(value => ({ value, label: this.$t('einvoice.reasons.' + value) })) },
          { key: 'text', label: this.$t('einvoice.details'), type: 'textarea', required: true }
        ],
        save: values => this.call('put', '/' + invoice._id + '/refuse', values)
      })
    }
  }
}
</script>

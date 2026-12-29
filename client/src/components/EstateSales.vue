<template>
  <div>
    <h2 class="text-title-large mt-4 mb-2">{{ $t('sale.title') }}</h2>
    <v-list v-if="sales.length > 0">
      <v-list-item v-for="sale in sales" :key="sale._id" :title="$t('sale.kinds.' + sale.kind) + ' - ' + $date(sale.date)" :subtitle="getDescription(sale)">
        <template v-slot:append>
          <v-btn icon="mdi-eye" variant="text" :title="$t('legal.read')" :href="$router.resolve('/pdf/condominium/' + condoid + '/sale/' + sale._id).href" target="_blank"></v-btn>
          <v-btn icon="mdi-file-pdf-box" variant="text" :loading="sending === sale._id" :title="$t('sale.generate')" @click="generate(sale)"></v-btn>
          <v-btn v-if="sale.kind === 'statement' && !sale.fee" icon="mdi-cash-plus" variant="text" :title="$t('sale.charge')" @click="charge(sale)"></v-btn>
          <v-btn v-if="sale.fee" icon="mdi-cash-remove" variant="text" :title="$t('sale.fee_remove')" @click="removeFee(sale)"></v-btn>
          <v-btn v-if="sale.kind === 'opposition' && !sale.sent" icon="mdi-check" variant="text" :title="$t('sale.set_sent')" @click="setSent(sale)"></v-btn>
          <v-btn v-if="!sale.fee" icon="mdi-delete" variant="text" :title="$t('form.remove')" @click="remove(sale)"></v-btn>
        </template>
      </v-list-item>
    </v-list>
    <div class="d-flex flex-wrap ga-2">
      <v-btn variant="outlined" @click="create('before')">{{ $t('sale.before_create') }}</v-btn>
      <v-btn color="primary" @click="create('statement')">{{ $t('sale.create') }}</v-btn>
      <v-btn variant="outlined" @click="oppose">{{ $t('sale.oppose') }}</v-btn>
      <v-btn variant="outlined" @click="$router.push('/condominium/' + condoid + '/estate/' + estateid + '/owner')">{{ $t('estate.changeowner') }}</v-btn>
    </div>
    <FormDialog ref="dialog" />
    <v-snackbar v-model="generated">{{ $t('sale.generated') }}</v-snackbar>
  </div>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import { formatAmount } from '@/plugins/format'
import CondominiumService from '@/services/CondominiumService'
import FundingService from '@/services/FundingService'
import UIService from '@/services/UIService'

const CLAIMS = ['recent', 'previous', 'mortgage', 'other']
const getAmounts = (values, keys) => Object.fromEntries(keys.filter(key => Number(values[key]) > 0).map(key => [key, Number(values[key])]))

/** Documents of the sale of an estate: before the promise, for the notary, and against a seller who leaves with a debt. */
export default {
  name: 'EstateSales',
  components: {
    FormDialog
  },
  props: {
    condoid: { type: String, required: true },
    estateid: { type: String, required: true }
  },
  data: () => ({
    sales: [],
    sending: undefined,
    generated: false
  }),
  mounted: function () {
    this.refresh()
  },
  methods: {
    refresh () {
      return FundingService.getSales(this.condoid, this.estateid).then((sales) => {
        this.sales = sales
      }, UIService.showRestError)
    },
    getDescription ({ sellers, fee, sent, figures: { amount, deadline, lots } }) {
      return [
        lots?.map(row => row.num).join(', '), sellers.map(({ name }) => name).join(', '), amount && formatAmount(amount) + ' €', fee && this.$t('sale.fee', { amount: formatAmount(fee.amount) + ' €' }),
        sent ? this.$t('sale.sent', { date: this.$date(sent) }) : deadline && this.$t('sale.deadline', { date: this.$date(deadline) })
      ].filter(Boolean).join(' - ')
    },
    async create (kind) {
      let linked
      try {
        const rows = await CondominiumService.getEstates(this.condoid)
        const current = rows.find(row => row._id === this.estateid)
        linked = rows.filter(row => current.group && row.group === current.group && row !== current)
      } catch (error) {
        return UIService.showRestError(error)
      }
      const isBefore = kind === 'before'
      const amounts = isBefore ? [] : ['deferred', 'guarantee', 'accelerated']
      this.$refs.dialog.open({
        title: this.$t(isBefore ? 'sale.before_create' : 'sale.create'),
        text: this.$t(isBefore ? 'sale.before_help' : 'sale.help'),
        fields: [
          ...(linked.length ? [{ key: 'others', label: this.$t('estate.shares.group'), type: 'select', multiple: true,
            items: linked.map(row => ({ value: row._id, label: row.num + (row.type ? ' - ' + this.$t('estate.type_' + row.type) : '') })) }] : []),
          { key: 'date', label: this.$t('sale.date'), type: 'date', required: true },
          ...amounts.map(key => ({ key, label: this.$t('sale.' + key), type: 'money' })),
          ...(isBefore ? [] : [{ key: 'litigation', label: this.$t('sale.litigation'), type: 'textarea' }])
        ],
        values: { date: new Date().toISOString() },
        save: ({ date, litigation, others, ...values }) => FundingService.createSale(this.condoid, this.estateid, {
          kind, date, estateids: [this.estateid, ...(others || [])], litigation: litigation || undefined, ...getAmounts(values, amounts)
        }),
        saved: () => this.refresh()
      })
    },
    async oppose () {
      try {
        const { amount, previous, date } = await FundingService.getSaleClaims(this.condoid, this.estateid)
        this.$refs.dialog.open({
          title: this.$t('sale.oppose'),
          text: this.$t('sale.oppose_help') + '\n\n' + this.$t('sale.seniority', { amount: formatAmount(amount) + ' €', date: this.$date(date) }) + (previous > 0 ? ' ' + this.$t('sale.due_previous') + ' : ' + formatAmount(previous) + ' €.' : ''),
          fields: [
            { key: 'received', label: this.$t('sale.received'), type: 'date', required: true },
            ...CLAIMS.map(key => ({ key, label: this.$t('sale.claim_' + key), type: 'money' })),
            { key: 'reason', label: this.$t('sale.reason'), type: 'textarea', required: true, hint: this.$t('sale.reason_hint') },
            { key: 'domicile', label: this.$t('sale.domicile'), required: true, hint: this.$t('sale.domicile_hint') }
          ],
          values: { received: new Date().toISOString(), recent: amount || undefined },
          save: ({ received, reason, domicile, ...values }) => FundingService.createSale(this.condoid, this.estateid, { kind: 'opposition', received, reason, domicile, claims: getAmounts(values, CLAIMS) }),
          saved: () => this.refresh()
        })
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    setSent ({ _id }) {
      this.$refs.dialog.open({
        title: this.$t('sale.set_sent'),
        fields: [{ key: 'date', label: this.$t('sale.sent_date'), type: 'date', required: true }],
        values: { date: new Date().toISOString() },
        save: ({ date }) => FundingService.setSaleSent(this.condoid, _id, date),
        saved: () => this.refresh()
      })
    },
    charge ({ _id }) {
      this.$refs.dialog.open({
        title: this.$t('sale.charge'),
        text: this.$t('sale.charge_help'),
        fields: [{ key: 'amount', label: this.$t('funding.amount'), type: 'money', required: true, max: 380 }],
        save: ({ amount }) => FundingService.chargeSale(this.condoid, _id, Number(amount)),
        saved: () => this.refresh()
      })
    },
    removeFee ({ _id }) {
      this.confirm('sale.fee_remove', undefined, () => FundingService.removeSaleFee(this.condoid, _id))
    },
    remove ({ _id }) {
      this.confirm('form.delete.title', 'sale.remove_text', () => FundingService.removeSale(this.condoid, _id))
    },
    confirm (title, text, save) {
      this.$refs.dialog.open({ title: this.$t(title), text: text && this.$t(text), confirm: true, save, saved: () => this.refresh() })
    },
    async generate ({ _id }) {
      this.sending = _id
      try {
        await FundingService.generateSale(this.condoid, _id)
        this.generated = true
      } catch (error) {
        UIService.showRestError(error)
      }
      this.sending = undefined
    }
  }
}
</script>

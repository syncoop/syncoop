<template>
  <div v-if="lease">
    <h3 class="text-display-small mb-5">{{ getTenantName(lease.tenants) }}</h3>
    <v-card class="mb-6">
      <v-card-title>{{ lease.refs.property?.label }}</v-card-title>
      <v-card-subtitle>{{ formatDay(lease.startdate) }}<template v-if="lease.enddate"> → {{ formatDay(lease.enddate) }}</template></v-card-subtitle>
      <v-table density="compact">
        <tbody>
          <tr v-if="lease.current"><th>{{ $t('sci.rent') }}</th><td><MoneyValue :value="lease.current.rent" nomark /></td></tr>
          <tr v-if="lease.current"><th>{{ $t('sci.charges') }}</th><td><MoneyValue :value="lease.current.charges" nomark /></td></tr>
          <tr><th>{{ $t('sci.deposit') }}</th><td><MoneyValue :value="lease.deposit" nomark /> ({{ $t('sci.deposit_paid') }}: <MoneyValue :value="lease.depositpaid" nomark />)</td></tr>
          <tr><th>{{ $t('sci.late') }}</th><td><span :class="{ 'text-red': lease.late > 0 }"><MoneyValue :value="lease.late" nomark /></span></td></tr>
          <tr v-if="lease.advance > 0"><th>{{ $t('sci.advance') }}</th><td><MoneyValue :value="lease.advance" nomark /></td></tr>
          <tr v-if="lease.index"><th>{{ $t('sci.index') }}</th><td>{{ lease.index.type }} {{ lease.index.quarter }}: {{ lease.index.value }}<template v-if="lease.nextrevision"> - {{ $t('sci.nextrevision', { date: formatDay(lease.nextrevision) }) }}</template></td></tr>
          <tr v-for="tenant in lease.tenants.filter(({ email }) => email)" :key="tenant.email"><th>{{ tenant.firstname }} {{ tenant.lastname }}</th><td>{{ tenant.email }}</td></tr>
          <tr v-if="lease.note"><th>{{ $t('sci.note') }}</th><td class="text-pre-line">{{ lease.note }}</td></tr>
        </tbody>
      </v-table>
      <v-card-actions v-if="canWrite" class="flex-wrap">
        <v-btn color="primary" variant="text" @click="pay">{{ $t('sci.pay') }}</v-btn>
        <v-btn variant="text" v-if="lease.late > 0" @click="remind">{{ $t('sci.remind') }}</v-btn>
        <v-btn variant="text" @click="settle">{{ $t('sci.settle') }}</v-btn>
        <v-btn variant="text" v-if="lease.index" @click="revise">{{ $t('sci.revise') }}</v-btn>
        <v-btn variant="text" @click="changeTerms">{{ $t('sci.terms') }}</v-btn>
        <v-btn variant="text" @click="end">{{ $t(lease.enddate ? 'sci.end_change' : 'sci.end') }}</v-btn>
        <v-btn variant="text" @click="edit">{{ $t('form.edit') }}</v-btn>
        <v-btn variant="text" color="error" @click="remove">{{ $t('form.remove') }}</v-btn>
      </v-card-actions>
    </v-card>

    <v-card>
      <v-card-title>{{ $t('sci.calls') }}</v-card-title>
      <v-table density="compact">
        <thead>
          <tr><th>{{ $t('sci.period') }}</th><th>{{ $t('sci.duedate') }}</th><th class="text-right">{{ $t('sci.rent') }}</th><th class="text-right">{{ $t('sci.charges') }}</th><th class="text-right">{{ $t('sci.paid') }}</th><th class="text-right">{{ $t('sci.remaining') }}</th><th></th></tr>
        </thead>
        <tbody>
          <tr v-for="call in calls" :key="call._id">
            <td>{{ call.type === 'settlement' ? $t('sci.settlement', { year: call.period }) : call.period }}<div v-if="call.reminders?.length" class="text-medium-emphasis">{{ $t('sci.reminded', { date: formatDay(call.reminders.at(-1)) }) }}</div></td>
            <td :class="{ 'text-red': call.late }">{{ formatDay(call.duedate) }}</td>
            <td class="text-right"><MoneyValue :value="call.rent" nomark /></td>
            <td class="text-right"><MoneyValue :value="call.charges" nomark /></td>
            <td class="text-right"><MoneyValue :value="call.paid" nomark /></td>
            <td class="text-right"><MoneyValue :value="call.remaining" nomark /></td>
            <td class="text-right">
              <v-btn v-if="call.receipt" size="small" variant="text" @click="$router.push('/condominium/' + condoid + '/document/' + call.receipt)">{{ $t('sci.receipt') }}</v-btn>
              <v-btn v-else-if="canWrite && call.type === 'rent' && call.remaining === 0 && call.total > 0" size="small" variant="text" :disabled="sending" @click="createReceipt(call)">{{ $t('sci.receipt_create') }}</v-btn>
              <v-btn v-if="canWrite && call.type === 'settlement'" icon="mdi-delete" size="small" variant="text" :title="$t('form.remove')" @click="askRemoval($t('sci.settlement', { year: call.period }), '/call/' + call._id)"></v-btn>
            </td>
          </tr>
        </tbody>
      </v-table>
    </v-card>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import SCIService from '@/services/SCIService'
import { formatAmount } from '@/plugins/format'
import { getIndexValues, getLeaseFields } from '@/utils/lease'
import sci, { getToday } from '@/utils/sci'

export default {
  name: 'SCILease',
  mixins: [sci],
  components: {
    FormDialog,
    MoneyValue
  },
  data: () => ({
    lease: undefined
  }),
  computed: {
    leaseid () {
      return this.$route.params.leaseid
    },
    calls () {
      return [...this.lease.calls].reverse()
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    async refresh () {
      try {
        this.lease = await this.get('/lease/' + this.leaseid)
      } catch (error) {
        this.showError(error)
      }
    },
    put (path, values) {
      return SCIService.put(this.condoid, '/lease/' + this.leaseid + path, values)
    },
    pay () {
      const categories = ['rent', 'rent_refund', 'deposit_in', 'deposit_out'].map(value => ({ value, label: this.$t('sci.category.' + value) }))
      const { rent = 0, charges = 0 } = this.lease.current || {}
      this.openForm({
        title: this.$t('sci.pay'),
        fields: [
          { key: 'category', label: this.$t('sci.category.title'), type: 'select', items: categories, required: true },
          { key: 'date', label: this.$t('sci.date'), type: 'date', required: true },
          { key: 'amount', label: this.$t('sci.amount'), type: 'money', required: true }
        ],
        values: { category: 'rent', date: getToday(), amount: this.lease.late || Math.round((rent + charges) * 100) / 100 },
        save: values => SCIService.post(this.condoid, '/operation', { ...values, lease: this.leaseid, label: this.$t('sci.category.' + values.category) + ' - ' + this.getTenantName(this.lease.tenants) })
      })
    },
    remind () {
      this.openForm({
        title: this.$t('sci.remind'), text: this.$t('sci.remind_help'), confirm: true, save: () => SCIService.post(this.condoid, '/lease/' + this.leaseid + '/reminder')
      })
    },
    createReceipt ({ _id }) {
      return this.run(() => SCIService.post(this.condoid, '/call/' + _id + '/receipt'))
    },
    async settle () {
      const year = new Date().getFullYear() - 1
      this.$refs.dialog.open({
        title: this.$t('sci.settle'),
        text: this.$t('sci.settle_help'),
        fields: [{ key: 'year', label: this.$t('sci.year'), type: 'number', step: 1, required: true }],
        values: { year },
        save: ({ year }) => this.get('/lease/' + this.leaseid + '/charges/' + year),
        saved: statement => this.confirmSettlement(statement)
      })
    },
    confirmSettlement ({ year, provisions, costs, days, total, items }) {
      const amount = value => formatAmount(value) + ' €'
      this.openForm({
        title: this.$t('sci.settlement', { year }),
        text: [
          ...items.map(({ label, amount: value, part }) => label + ': ' + amount(value) + ' → ' + amount(part)),
          this.$t('sci.settle_days', { days, total }),
          this.$t('sci.settle_provisions', { amount: amount(provisions) })
        ].join('\n'),
        fields: [{ key: 'costs', label: this.$t('sci.settle_costs'), type: 'money', required: true }],
        values: { costs },
        save: values => SCIService.post(this.condoid, '/lease/' + this.leaseid + '/charges', { year, ...values })
      })
    },
    revise () {
      const [year, quarter] = this.lease.index.quarter.split('-')
      this.openForm({
        title: this.$t('sci.revise'),
        text: this.$t('sci.revise_help', this.lease.index),
        fields: [
          { key: 'date', label: this.$t('sci.revise_date'), type: 'date', required: true },
          { key: 'quarter', label: this.$t('sci.index_quarter'), required: true },
          { key: 'value', label: this.$t('sci.index_value'), type: 'number', required: true, hint: this.$t('sci.index_value_help') }
        ],
        values: { date: [getToday(), this.lease.nextrevision?.slice(0, 10) || ''].sort().at(-1), quarter: (Number(year) + 1) + '-' + quarter },
        save: values => this.put('/revision', values)
      })
    },
    changeTerms () {
      this.openForm({
        title: this.$t('sci.terms'),
        text: this.$t('sci.terms_help'),
        fields: [
          { key: 'date', label: this.$t('sci.terms_date'), type: 'date', required: true },
          { key: 'rent', label: this.$t('sci.rent'), type: 'money', required: true },
          { key: 'charges', label: this.$t('sci.charges'), type: 'money', required: true }
        ],
        values: { date: getToday(), rent: this.lease.current?.rent, charges: this.lease.current?.charges },
        save: values => this.put('/terms', values)
      })
    },
    end () {
      this.openForm({
        title: this.$t('sci.end'),
        text: this.$t('sci.end_help'),
        fields: [{ key: 'enddate', label: this.$t('sci.enddate'), type: 'date' }],
        values: { enddate: this.lease.enddate || getToday() },
        save: ({ enddate }) => this.put('/end', { enddate: enddate || null })
      })
    },
    edit () {
      const { tenants, paymentday, deposit, renewaldate, index, note } = this.lease
      this.openForm({
        title: this.$t('sci.lease'),
        fields: values => getLeaseFields(this.$t, values),
        values: { tenants, paymentday, deposit, renewaldate, note, indextype: index?.type, indexquarter: index?.quarter, indexvalue: index?.value },
        save: values => this.put('', getIndexValues(values))
      })
    },
    remove () {
      this.$refs.dialog.open({
        title: this.$t('form.delete.title'),
        text: this.$t('sci.removal', { name: this.getTenantName(this.lease.tenants) }),
        confirm: true,
        save: () => SCIService.remove(this.condoid, '/lease/' + this.leaseid),
        saved: () => this.$router.push('/condominium/' + this.condoid + '/rentals')
      })
    }
  }
}
</script>

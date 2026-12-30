<template>
  <div v-if="lease">
    <h3 class="text-headline-large mb-5">{{ getTenantName(lease) }}</h3>
    <div v-if="canWrite && (!lease.enddate || new Date(lease.enddate) >= new Date())" class="mb-3">
      <BookletDialog :lease="leaseid" />
    </div>
    <v-card class="mb-6">
      <v-card-title>{{ lease.refs.property?.label }}</v-card-title>
      <v-card-subtitle>{{ formatDay(lease.startdate) }}<template v-if="lease.enddate"> → {{ formatDay(lease.enddate) }}</template></v-card-subtitle>
      <v-table density="compact">
        <tbody>
          <tr v-if="lease.kind"><th>{{ $t('sci.kind.title') }}</th><td>{{ $t('sci.kind.' + lease.kind) }}</td></tr>
          <tr v-if="lease.current">
            <th>{{ $t(isFarm ? 'sci.rural.rent' : 'sci.rent') }}</th>
            <td>
              <MoneyValue :value="lease.current.rent" nomark />
              <template v-if="isFarm"> ({{ $t('sci.rural.paid', { months: months }) }})</template>
              <v-btn v-else-if="lease.canEstimateRent" variant="text" color="primary" size="small" class="ms-2"
                :icon="marketRent ? 'mdi-chevron-up' : 'mdi-calculator'" :loading="estimating" :aria-expanded="!!marketRent"
                :title="rentAction" :aria-label="rentAction" @click="toggleRent" />
            </td>
          </tr>
          <LocalRent v-if="marketRent?.rate" :rent="marketRent" :current="lease.current?.rent" />
          <tr v-else-if="marketRent"><th>{{ $t('sci.market.referenceRent') }}</th><td>{{ $t('sci.market.none') }}</td></tr>
          <tr v-if="lease.current"><th>{{ $t(lease.flatcharges ? 'sci.kind.flat' : (isFarm ? 'sci.rural.charges' : 'sci.charges')) }}</th><td><MoneyValue :value="lease.current.charges" nomark /></td></tr>
          <tr v-if="lease.aid"><th>{{ $t('sci.aid.title') }}</th><td>{{ [$t('sci.aid.' + lease.aid.office), lease.aid.amount > 0 && formatAmount(lease.aid.amount) + ' €', lease.aid.direct && $t('sci.aid.rest', { amount: formatAmount(lease.own) + ' €' })].filter(Boolean).join(' - ') }}</td></tr>
          <tr v-if="lease.vat"><th>{{ $t('sci.vat.rate') }}</th><td>{{ lease.vat }} %</td></tr>
          <tr><th>{{ $t('sci.deposit') }}</th><td><MoneyValue :value="lease.deposit" nomark /> ({{ $t('sci.deposit_paid') }}: <MoneyValue :value="lease.depositpaid" nomark />)</td></tr>
          <tr><th>{{ $t('sci.late') }}</th><td><span :class="{ 'text-red': lease.late > 0 }"><MoneyValue :value="lease.late" nomark /></span></td></tr>
          <tr v-if="lease.advance > 0"><th>{{ $t('sci.advance') }}</th><td><MoneyValue :value="lease.advance" nomark /></td></tr>
          <tr v-if="lease.index"><th>{{ $t('sci.index') }}</th><td>{{ lease.index.type }} {{ lease.index.quarter }}: {{ lease.index.value }}<template v-if="lease.nextrevision"> - {{ $t('sci.nextrevision', { date: formatDay(lease.nextrevision) }) }}</template></td></tr>
          <tr v-if="lease.renewal"><th>{{ $t('sci.rural.renewal') }}</th><td>{{ $t('sci.rural.renewal_text', { end: formatDay(lease.renewal.enddate), notice: formatDay(lease.renewal.notice) }) }}</td></tr>
          <tr v-for="tenant in lease.tenants.filter(({ email, phone }) => email || phone)" :key="tenant.email + tenant.phone"><th>{{ tenant.firstname }} {{ tenant.lastname }}</th><td>{{ [tenant.email, tenant.phone].filter(Boolean).join(' - ') }}</td></tr>
          <tr v-if="lease.note"><th>{{ $t('sci.note') }}</th><td class="text-pre-line">{{ lease.note }}</td></tr>
        </tbody>
      </v-table>
      <v-card-actions v-if="canWrite" class="flex-wrap">
        <v-btn v-if="!isFarm" color="primary" variant="tonal" prepend-icon="mdi-file-sign" @click="$refs.documents.create('lease')">{{ $t('sci.letters.lease_create') }}</v-btn>
        <v-btn color="primary" variant="tonal" prepend-icon="mdi-trending-up" :disabled="sending" @click="adjust">{{ $t('sci.adjust.title') }}</v-btn>
        <v-btn color="primary" variant="text" @click="pay">{{ $t('sci.pay') }}</v-btn>
        <v-btn variant="text" v-if="lease.late > 0" @click="$router.push({ path: '/condominium/' + condoid + '/late', query: { target: leaseid } })">{{ $t('late.title') }}</v-btn>
        <v-btn v-if="!lease.flatcharges" variant="text" @click="settle">{{ $t('sci.settle') }}</v-btn>
        <v-btn variant="text" @click="changeTerms()">{{ $t('sci.terms') }}</v-btn>
        <v-btn variant="text" @click="end">{{ $t(lease.enddate ? 'sci.end_change' : 'sci.end') }}</v-btn>
        <v-btn variant="text" @click="edit()">{{ $t('form.edit') }}</v-btn>
        <v-btn variant="text" color="error" @click="remove">{{ $t('form.remove') }}</v-btn>
      </v-card-actions>
    </v-card>

    <LeaseAid v-if="canWrite && lease.aidstate" class="mb-6" :lease="lease" :sending="sending" @change="values => run(() => put('/aid', values))" />

    <LeaseDocuments v-if="canWrite" ref="documents" class="mb-6" :lease="lease" @review-terms="changeTerms" @review-lease="edit" />

    <PendingRents :key="lease._id" :leases="[lease]" @saved="refresh" />
    <v-card>
      <v-card-title>{{ $t('sci.calls') }}</v-card-title>
      <v-table density="compact">
        <thead>
          <tr><th>{{ $t('sci.period') }}</th><th>{{ $t('sci.duedate') }}</th><th class="text-right">{{ $t('sci.rent') }}</th><th class="text-right">{{ $t('sci.charges') }}</th><th v-if="lease.vat" class="text-right">{{ $t('sci.vat.title') }}</th><th class="text-right">{{ $t('sci.paid') }}</th><th class="text-right">{{ $t('sci.remaining') }}</th><th></th></tr>
        </thead>
        <tbody>
          <tr v-for="call in calls" :key="call._id">
            <td>{{ getLabel(call) }}<div v-if="call.number" class="text-medium-emphasis">{{ call.number }}</div></td>
            <td :class="{ 'text-red': call.late }">{{ formatDay(call.duedate) }}</td>
            <td class="text-right"><MoneyValue :value="call.rent" nomark /></td>
            <td class="text-right"><MoneyValue :value="call.charges" nomark /></td>
            <td v-if="lease.vat" class="text-right"><MoneyValue :value="call.vat" nomark /></td>
            <td class="text-right"><MoneyValue :value="call.paid" nomark /><div v-if="call.aid" class="text-medium-emphasis">{{ $t('sci.aid.received', { amount: formatAmount(call.aid) + ' €' }) }}</div><div v-if="call.credited" class="text-medium-emphasis">{{ $t('sci.credited', { amount: formatAmount(call.credited.rent + call.credited.charges + call.credited.vat) + ' €' }) }}</div></td>
            <td class="text-right"><MoneyValue :value="call.remaining" nomark /><div v-if="call.pending" class="text-medium-emphasis">{{ $t('sci.aid.pending', { amount: formatAmount(call.pending) + ' €' }) }}</div></td>
            <td class="text-right">
              <v-btn v-if="call.receipt" size="small" variant="text" @click="$router.push('/condominium/' + condoid + '/document/' + call.receipt)">{{ $t('sci.receipt') }}</v-btn>
              <v-btn v-else-if="canWrite && call.type === 'rent' && call.remaining === 0 && !call.awaiting && call.paid > 0" size="small" variant="text" :disabled="sending" @click="createReceipt(call)">{{ $t('sci.receipt_create') }}</v-btn>
              <v-btn v-if="canWrite && call.type !== 'fee'" size="small" variant="text" @click="$refs.documents.create({ rent: 'notice' }[call.type] || call.type, call._id)">{{ $t('sci.letters.' + getDocument(call)) }}</v-btn>
              <template v-if="canWrite && call.number">
                <v-btn icon="mdi-file-pdf-box" size="small" variant="text" :title="$t('einvoice.pdf')" :disabled="sending" @click="saveInvoice(call, 'pdf')"></v-btn>
                <v-btn icon="mdi-file-code-outline" size="small" variant="text" :title="$t('einvoice.file')" :disabled="sending" @click="saveInvoice(call, 'xml')"></v-btn>
                <v-chip v-if="invoices[call._id]" size="small" :color="['failed', 'rejected', 'refused'].includes(invoices[call._id].state) ? 'error' : undefined" @click="$router.push('/condominium/' + condoid + '/einvoices?tab=out')">{{ $t('einvoice.states.' + invoices[call._id].state) }}</v-chip>
                <v-btn v-if="platform && canSend(call)" icon="mdi-send" size="small" variant="text" :title="$t('einvoice.send')" :disabled="sending" @click="sendInvoice(call)"></v-btn>
              </template>
              <v-btn v-if="canWrite && call.type === 'settlement' && !call.canceled" icon="mdi-delete" size="small" variant="text" :title="$t('form.remove')" @click="askRemoval($t('sci.settlement', { year: call.period }), '/call/' + call._id)"></v-btn>
            </td>
          </tr>
        </tbody>
      </v-table>
    </v-card>
    <VaultPanel v-if="canWrite && lease" :key="leaseid" :condoid="condoid" :leaseid="leaseid" />
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import BookletDialog from '@/components/BookletDialog.vue'
import VaultPanel from '@/components/VaultPanel.vue'
import PendingRents from '@/components/sci/PendingRents.vue'
import FormDialog from '@/components/FormDialog.vue'
import LeaseAid from '@/components/sci/LeaseAid.vue'
import LeaseDocuments from '@/components/sci/LeaseDocuments.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import ConnectorService from '@/services/ConnectorService'
import LocalRent from '@/components/LocalRent.vue'
import SCIService from '@/services/SCIService'
import { formatAmount } from '@/plugins/format'
import { getAidValues, getIndexFields, getLeaseFields, getLeaseValues, getMonths, isRural } from '@/utils/lease'
import sci, { getToday } from '@/utils/sci'

export default {
  name: 'SCILease',
  mixins: [sci],
  components: {
    PendingRents,
    BookletDialog,
    LocalRent,
    VaultPanel,
    FormDialog,
    LeaseAid,
    LeaseDocuments,
    MoneyValue
  },
  data: () => ({
    lease: undefined,
    marketRent: null,
    estimating: false,
    platform: undefined,
    invoices: {} // By rent
  }),
  computed: {
    rentAction () {
      return this.$t(this.marketRent ? 'sci.market.hideRent' : 'sci.market.estimateRent')
    },
    leaseid () {
      return this.$route.params.leaseid
    },
    isFarm () {
      return isRural(this.lease)
    },
    months () {
      return getMonths().filter(({ value }) => this.lease.paymentmonths.includes(value)).map(({ label }) => this.lease.paymentday + ' ' + label).join(', ')
    },
    calls () {
      return [...this.lease.calls].reverse()
    }
  },
  mounted: async function () {
    await this.refresh()
    // From a task, or from the list of the leases
    const actions = { lease: () => this.write(), adjust: () => this.adjust(), settle: () => this.settle() }
    if (this.lease && this.canWrite) {
      await this.$nextTick()
      actions[this.$route.query.action]?.()
    }
  },
  methods: {
    formatAmount,
    getLabel ({ type, period, total, label: name }) {
      if (type === 'fee') {
        return name + ' (' + formatAmount(total) + ' €)'
      }
      const label = period.length === 4 ? this.$t('sci.settlement', { year: period }) : period
      return type === 'correction' ? this.$t(total < 0 ? 'sci.credit_note' : 'sci.additional_invoice', { label }) : label
    },
    getDocument ({ type, total }) {
      if (type === 'rent') {
        return this.lease.vat ? 'invoice' : 'notice'
      }
      return type === 'correction' && total > 0 ? 'invoice' : type
    },
    async toggleRent () {
      if (this.marketRent) {
        this.marketRent = null
        return
      }
      const lease = this.lease
      this.estimating = true
      try {
        const { marketRent } = await this.get('/lease/' + lease._id + '/market-rent')
        if (lease === this.lease) this.marketRent = marketRent || {}
      } catch (error) {
        this.showError(error)
      } finally {
        this.estimating = false
      }
    },
    async refresh () {
      try {
        this.lease = await this.get('/lease/' + this.leaseid)
        this.marketRent = null
        if (this.canWrite && this.lease.vat) {
          const [accounts, invoices] = await Promise.all(['/einvoices/accounts', '/einvoices?direction=out'].map(path => ConnectorService.call(this.condoid, 'get', path)))
          this.platform = accounts.find(({ connected, broken }) => connected && !broken)
          this.invoices = Object.fromEntries(invoices.map(invoice => [invoice.call, invoice]))
        }
      } catch (error) {
        this.showError(error)
      }
    },
    put (path, values) {
      return SCIService.put(this.condoid, '/lease/' + this.leaseid + path, values)
    },
    pay () {
      const categories = ['rent', 'rent_refund', 'deposit_in', 'deposit_out'].map(value => ({ value, label: this.$t('sci.category.' + value) }))
      this.openForm({
        title: this.$t('sci.pay'),
        fields: ({ category }) => [
          { key: 'category', label: this.$t('sci.category.title'), type: 'select', items: categories, required: true },
          ...(this.lease.aid?.direct && category === 'rent' ? [{ key: 'payer', label: this.$t('sci.aid.payer'), type: 'select', required: true, items: [{ value: 'tenant', label: this.$t('sci.aid.tenant') }, { value: 'aid', label: this.$t('sci.aid.' + this.lease.aid.office) }] }] : []),
          { key: 'date', label: this.$t('sci.date'), type: 'date', required: true },
          { key: 'amount', label: this.$t('sci.amount'), type: 'money', required: true }
        ],
        values: { category: 'rent', payer: this.lease.aid?.direct ? 'tenant' : undefined, date: getToday(), amount: this.lease.late || this.lease.own },
        save: values => SCIService.post(this.condoid, '/operation', { ...values, lease: this.leaseid, label: this.$t('sci.category.' + values.category) + ' - ' + this.getTenantName(this.lease) })
      })
    },
    canSend ({ _id }) {
      const invoice = this.invoices[_id]
      return !invoice || ['failed', 'rejected'].includes(invoice.state) || (invoice.test && !this.platform.test)
    },
    sendInvoice ({ _id, number }) {
      const { error } = this.invoices[_id] || {}
      this.openForm({
        title: this.$t('einvoice.send'), text: (error === 'mail_unreachable' ? this.$t('mail.retry_uncertain') + '\n\n' : '') + this.$t('einvoice.send_help', { number }), confirm: true,
        save: () => ConnectorService.call(this.condoid, 'post', '/einvoices/call/' + _id)
      })
    },
    async saveInvoice ({ _id, number }, format) {
      this.sending = true
      try {
        await ConnectorService.save(this.condoid, '/einvoices/call/' + _id + '?format=' + format, number + '.' + format, 'application/' + format)
      } catch (error) {
        this.showError(error)
      } finally {
        this.sending = false
      }
    },
    createReceipt ({ _id }) {
      return this.run(() => ConnectorService.call(this.condoid, 'post', '/generators/receipt/document', { lease: this.leaseid, period: _id }))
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
    /** The contract, with what was written for the previous one. */
    async write () {
      await this.$refs.documents.refresh()
      this.$refs.documents.create('lease')
    },
    /** The rent with its index, and the provision for the charges, in one step. */
    async adjust () {
      this.sending = true
      try {
        this.openAdjustment(await this.get('/lease/' + this.leaseid + '/adjustment'))
      } catch (error) {
        this.showError(error)
      } finally {
        this.sending = false
      }
    },
    openAdjustment ({ date, blocked, late, index, charges }) {
      const { current, index: base, flatcharges } = this.lease
      const amount = value => formatAmount(value) + ' €'
      const next = date?.slice(0, 10)
      const [year, quarter] = base?.quarter.split('-') || []
      const isDue = !!next && next <= getToday()
      const getRent = value => value > 0 ? this.$t('sci.adjust.rent', { rent: amount(Math.round(current.rent * value / base.value * 100) / 100), previous: amount(current.rent) }) : undefined
      this.openForm({
        title: this.$t('sci.adjust.title'),
        text: [
          next && this.$t('sci.revise_help', base),
          next && !isDue && this.$t('sci.adjust.early', { date: this.formatDay(next) }),
          next && !index && this.$t('sci.adjust.noindex'),
          late && this.lease.refs.property?.type === 'dwelling' && this.$t('sci.adjust.late'),
          blocked && this.$t('sci.adjust.blocked'),
          !base && this.$t('sci.adjust.fixed'),
          this.lease.vat && this.$t('sci.correction_help')
        ].filter(Boolean).join('\n\n'),
        fields: values => [
          { key: 'date', label: this.$t('sci.terms_date'), type: 'date', required: true },
          ...(next ? [{ key: 'revised', label: this.$t('sci.revise'), type: 'checkbox' }] : []),
          ...(values.revised ? [
            ...getIndexFields(this.$t, base.type).map(field => field.key === 'value' ? { ...field, hint: getRent(values.value) || field.hint } : field),
            { key: 'letter', label: this.$t('sci.adjust.letter'), type: 'checkbox' }
          ] : []),
          ...(flatcharges ? [] : [{
            key: 'charges', label: this.$t(this.isFarm ? 'sci.rural.charges' : 'sci.charges'), type: 'money', required: true,
            hint: charges && this.$t(this.isFarm ? 'sci.adjust.costs_year' : 'sci.adjust.costs', { year: charges.year, costs: amount(charges.costs), provision: amount(charges.provision) })
          }])
        ],
        values: {
          date: isDue || !next ? getToday() : next, revised: isDue, letter: true, charges: current.charges,
          ...(next && { quarter: index?.quarter || [Number(year) + 1, quarter].filter(Boolean).join('-'), value: index?.value })
        },
        save: async ({ date, revised, quarter, value, letter, charges = current.charges }) => {
          if (revised) {
            await this.put('/revision', { date, quarter, value, charges })
            return letter
          }
          if (Number(charges) !== current.charges) {
            await this.put('/terms', { date, rent: current.rent, charges })
          }
        },
        saved: async letter => {
          await this.refresh()
          if (letter) {
            await this.$refs.documents.createLetter('revision')
          }
        }
      })
    },
    getHelp (key) {
      return this.$t(key) + (this.lease.vat ? '\n\n' + this.$t('sci.correction_help') : '')
    },
    changeTerms ({ rent, charges } = {}) {
      const start = this.lease.startdate.slice(0, 10)
      const today = getToday()
      this.openForm({
        title: this.$t('sci.terms'),
        text: this.getHelp('sci.terms_help'),
        fields: [
          { key: 'date', label: this.$t('sci.terms_date'), type: 'date', required: true },
          { key: 'rent', label: this.$t(this.isFarm ? 'sci.rural.rent' : 'sci.rent'), type: 'money', required: true },
          { key: 'charges', label: this.$t(this.isFarm ? 'sci.rural.charges' : 'sci.charges'), type: 'money', required: true }
        ],
        values: { date: start > today ? start : today, rent: rent ?? this.lease.current?.rent, charges: charges ?? this.lease.current?.charges },
        save: values => this.put('/terms', values)
      })
    },
    end () {
      this.openForm({
        title: this.$t('sci.end'),
        text: this.getHelp('sci.end_help'),
        fields: [{ key: 'enddate', label: this.$t('sci.enddate'), type: 'date' }],
        values: { enddate: this.lease.enddate || getToday() },
        save: ({ enddate }) => this.put('/end', { enddate: enddate || null })
      })
    },
    edit (suggestions = {}) {
      const { tenants, business, paymentday, deposit, renewaldate, index, note, emails, einvoice, kind, furnished, flatcharges } = this.lease
      this.openForm({
        title: this.$t('sci.lease'),
        fields: values => getLeaseFields(this.$t, values, { type: this.lease.refs.property?.type, regime: this.regime, invoiced: !!this.lease.vat, created: true }),
        values: { kind, furnished, flatcharges, tenants, businessname: business?.name, businesssiren: business?.siren, paymentday: suggestions.paymentday ?? paymentday, deposit: suggestions.deposit ?? deposit, renewaldate, note, einvoice, ...emails, indextype: index?.type, indexquarter: index?.quarter, indexvalue: index?.value, ...getAidValues(this.lease) },
        save: values => this.put('', getLeaseValues(values))
      })
    },
    remove () {
      this.$refs.dialog.open({
        title: this.$t('form.delete.title'),
        text: this.$t('sci.removal', { name: this.getTenantName(this.lease) }),
        confirm: true,
        save: () => SCIService.remove(this.condoid, '/lease/' + this.leaseid),
        saved: () => this.$router.push('/condominium/' + this.condoid + '/rentals')
      })
    }
  }
}
</script>

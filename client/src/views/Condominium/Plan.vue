<template>
  <div>
    <h3 class="text-headline-large mb-5">{{ $t(hoaid ? 'plan.title_pro' : 'plan.title') }}</h3>
    <v-alert v-if="result" :type="result.type" variant="tonal" class="mb-4">{{ $t('plan.result.' + result.key) }}</v-alert>
    <p v-if="plan && !plan.enabled">{{ $t('plan.off') }}</p>
    <template v-else-if="plan">
      <v-alert v-if="plan.suspended" type="warning" class="mb-4">{{ $t('ops.suspended') }}</v-alert>
      <v-alert v-else-if="plan.trial && new Date(plan.trial) > new Date()" type="info" class="mb-4">{{ $t('ops.trial') }} · {{ plan.trial.slice(0, 10) }}</v-alert>
      <v-alert v-if="plan.shared" type="info" variant="tonal" class="mb-4">{{ $t('plan.shared', { date: formatLastDay(plan.shared) }) }}</v-alert>
      <v-alert v-if="plan.managedBy" class="mb-4" type="info" variant="tonal">
        {{ $t('plan.managed') }}
        <v-btn v-if="plan.canManage" variant="text" :to="'/hoa/' + plan.managedBy + '/plan'">{{ $t('plan.title_pro') }}</v-btn>
      </v-alert>
      <v-card v-else class="mb-4">
        <v-card-title class="text-wrap">{{ plan.name }} <v-chip v-if="plan.until" size="small" color="success">{{ $t('plan.until', { date: formatLastDay(plan.until) }) }}</v-chip></v-card-title>
        <v-card-text>
          <p v-if="plan.description" class="mb-2 text-pre-line">{{ plan.description }}</p>
          <p v-if="hoaid" class="mb-2">{{ $t('plan.pro_covers') }}</p>
          <p v-if="plan.units">{{ $t('plan.usage', { count: plan.units.lot + plan.units.rental, included: plan.units.included }) }}</p>
          <ul class="ml-5 mb-2">
            <li v-if="plan.bank">{{ $t('plan.bank') }}</li>
            <li v-if="plan.letters > 0">{{ $t('plan.letters', { count: plan.letters }) }}. {{ $t('plan.letters_long', { pages: plan.mail.pages }) }}</li>
            <li v-if="plan.signatures > 0">{{ $t('plan.signatures', { count: plan.signatures }) }}. {{ $t('plan.signatures_long', { people: plan.sign.people }) }}</li>
          </ul>
          <p>{{ $t('plan.free') }}</p>
          <p class="mt-2"><strong>{{ $t('plan.price', { total: formatAmount(plan.total), price: formatAmount(plan.price), count: plan.months }) }}</strong></p>
          <p v-if="details.length > 1" class="mb-2 text-medium-emphasis">{{ details.join(' + ') }}</p>
          <p v-if="plan.mail && plan.mail.total > 0" class="my-2"><strong>{{ $t('plan.letters_left', plan.mail) }}</strong></p>
          <p v-if="plan.sign && plan.sign.total > 0" class="my-2"><strong>{{ $t('plan.signatures_left', plan.sign) }}</strong></p>
          <p v-if="plan.mail || plan.sign" class="text-medium-emphasis">{{ $t('plan.letters_end') }}</p>
          <v-alert v-if="plan.checkout === false" type="info" variant="tonal">{{ $t('error.codes.plan_checkout') }}</v-alert>
          <p v-else class="text-medium-emphasis">{{ $t(plan.canRenew ? 'plan.renewHelp' : 'plan.help') }}</p>
          <div v-for="active in plan.orders.filter(item => item.autoRenew && item.state === 'paid')" :key="active._id">
            {{ $t('plan.renewActive', { amount: formatAmount(active.total), date: active.to.slice(0, 10) }) }}
            <v-btn v-if="writable" variant="text" :disabled="sending" @click="run(() => call('put', '/order/' + active._id + '/stop'))">{{ $t('plan.stopRenew') }}</v-btn>
          </div>
          <p v-if="plan.terms"><a :href="plan.terms" target="_blank" rel="noopener noreferrer">{{ $t('plan.terms') }}</a></p>
        </v-card-text>
        <v-card-actions v-if="writable && !waiting && plan.checkout !== false">
          <v-btn color="primary" variant="text" :disabled="sending || plan.suspended" @click="order('plan')">{{ $t(plan.until ? 'plan.extend' : 'plan.order') }}</v-btn>
          <v-btn v-if="plan.until && plan.mail && plan.mail.price > 0" variant="text" :disabled="sending || plan.suspended" @click="order('letters')">{{ $t('plan.add_letters') }}</v-btn>
        </v-card-actions>
      </v-card>
      <v-card v-if="waiting" class="mb-4" variant="outlined">
        <v-card-title class="text-wrap">{{ $t('plan.topay', { amount: formatAmount(waiting.total) }) }}</v-card-title>
        <v-card-text>
          <template v-if="plan.iban">
            <h4 class="text-title-medium">{{ $t('online.transfer') }}</h4>
            <p>{{ $t('plan.transfer_help') }}</p>
            <p class="my-2">{{ $t('online.beneficiary') }}: <strong>{{ plan.seller }}</strong><br />IBAN: <strong>{{ plan.iban.replace(/(.{4})/g, '$1 ').trim() }}</strong><template v-if="plan.bic"><br />BIC: <strong>{{ plan.bic }}</strong></template><br />{{ $t('online.transfer_label') }}: <strong>{{ waiting.reference }}</strong></p>
          </template>
          <template v-if="writable && plan.providers.length > 0">
            <h4 class="text-title-medium mt-4 mb-2">{{ $t('online.card') }}</h4>
            <v-checkbox v-if="plan.canRenew && waiting.kind === 'plan' && waiting.total === plan.total && plan.providers.some(p => p.recurring && !p.test)" v-model="recurring" :label="$t('plan.renewConsent', { amount: formatAmount(waiting.total), months: waiting.months })" />
            <v-btn v-for="provider in plan.providers" :key="provider.provider" class="mr-2 mb-2" color="primary" :disabled="sending || plan.suspended || (recurring && (!provider.recurring || provider.test))" @click="pay(provider)">{{ $t('online.with', { name: provider.name }) }}{{ provider.test ? ' (' + $t('connector.test') + ')' : '' }}</v-btn>
          </template>
        </v-card-text>
        <v-card-actions v-if="writable"><v-btn variant="text" :disabled="sending" @click="run(() => call('put', '/order/' + waiting._id + '/cancel'))">{{ $t('plan.cancel') }}</v-btn></v-card-actions>
      </v-card>
      <v-card v-if="plan.orders.length > 0">
        <v-card-title>{{ $t('plan.orders') }}</v-card-title>
        <PlanOrders v-if="!hoaid" :orders="plan.orders" />
        <PlanOrders v-else :orders="plan.orders">
          <template v-slot="{ order: item }">
            <v-btn v-if="item.invoice" icon="mdi-download" size="small" variant="text" :title="$t('einvoice.invoice')" @click="download(item, 'invoice')"></v-btn>
            <v-btn v-if="item.credit" icon="mdi-file-undo" size="small" variant="text" :title="$t('einvoice.credit')" @click="download(item, 'credit')"></v-btn>
          </template>
        </PlanOrders>
      </v-card>
    </template>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import PlanOrders from '@/components/PlanOrders.vue'
import ConnectorService from '@/services/ConnectorService'
import ExpenseService from '@/services/ExpenseService'
import { formatAmount } from '@/plugins/format'
import sci from '@/utils/sci'

/** Paid plan of the service, ordered by a condominium or an SCI for itself, or by an organisation for everything it manages. */
export default {
  name: 'PlanPage',
  mixins: [sci],
  components: {
    FormDialog,
    PlanOrders
  },
  data: () => ({
    recurring: false,
    plan: undefined,
    result: undefined
  }),
  computed: {
    hoaid () {
      return this.$route.params.hoaid
    },
    writable () {
      // The page of an organisation is only for its owner
      return !!this.hoaid || this.canWrite
    },
    details () {
      const { base, entity, entities, person, people } = this.plan
      return [
        this.$t('plan.detail.base', { price: formatAmount(base) }), ...(entity > 0 ? [this.$t('plan.detail.entity', { count: entities, price: formatAmount(entity) })] : []),
        ...(person > 0 ? [this.$t('plan.detail.person', { count: people, price: formatAmount(person) })] : []),
        ...(this.plan.extras || []).map(line => this.$t(this.plan.units && line.key === 'rental' ? 'plan.properties' : 'plan.units.' + line.key) + ' · ' + line.count + ' × ' + formatAmount(line.unit) + ' €')
      ]
    },
    waiting () {
      return this.plan.orders.find(({ state }) => state === 'waiting')
    }
  },
  mounted: async function () {
    await this.check()
    await this.refresh()
  },
  methods: {
    formatAmount,
    call (method, path = '', data = undefined) {
      return this.hoaid ? ConnectorService.callOrganisation(this.hoaid, method, '/plan' + path, data) : ConnectorService.call(this.condoid, method, '/plan' + path, data)
    },
    async refresh () {
      try {
        this.recurring = false
        this.plan = await this.call('get')
      } catch (error) {
        this.showError(error)
      }
    },
    /** Back from the page of the provider: ask whether it is really paid. */
    async check () {
      const { payment } = this.$route.query
      if (!payment) {
        return
      }
      try {
        const { state, test } = await this.call('post', '/check', { payment })
        const key = test ? 'test' : ({ paid: 'paid', pending: 'pending', failed: 'failed' }[state] || 'canceled')
        this.result = { key, type: { paid: 'success', failed: 'error' }[key] || 'info' }
      } catch {
        this.result = { key: 'pending', type: 'info' }
      }
    },
    async getCategories () {
      return this.condoStore.isSCI
        ? (await this.get('/categories')).filter(({ sign, needs }) => sign < 0 && !needs).map(({ key }) => ({ value: key, label: this.$t('sci.category.' + key) }))
        : (await ExpenseService.getCategories(this.condoStore.locale.region)).map(({ _id, label, code }) => ({ value: _id, label, code }))
    },
    /** The server computes the same amount, and refuses the order when it differs. */
    getTotal (kind, letters) {
      const round = value => Math.round((value + Number.EPSILON) * 100) / 100
      const price = round((kind === 'plan' ? this.plan.price : 0) + (Number(letters) || 0) * (this.plan.mail?.price || 0))
      return round(price + round(price * this.plan.rate / 100))
    },
    /** `kind` is `plan`, or `letters` for some more ones only. */
    async order (kind) {
      let categories
      try {
        categories = this.hoaid ? [] : await this.getCategories()
      } catch (error) {
        this.showError(error)
        return
      }
      const { name, seller, months, mail, terms, letters: count } = this.plan
      const only = kind === 'letters'
      this.openForm({
        title: this.$t(only ? 'plan.add_letters' : 'plan.order'),
        text: ({ letters }) => {
          const total = formatAmount(this.getTotal(kind, letters))
          return only ? this.$t('plan.letters_text', { seller }) + ' ' + this.$t('plan.order_total', { total }) : this.$t('plan.order_text', { name, seller, total, count: months })
        },
        values: { letters: only ? 10 : 0, category: categories.find(({ value, code }) => value === 'management' || code === 'services')?.value },
        fields: [
          ...(mail?.price > 0 ? [{ key: 'letters', type: 'number', step: 1, min: only ? 1 : 0, label: this.$t(only ? 'plan.added_only' : 'plan.added', { price: formatAmount(mail.price) }), hint: this.$t(only ? 'plan.added_only_help' : 'plan.added_help', { count }) }] : []),
          ...(this.hoaid ? [{ key: 'siren', label: this.$t('plan.siren'), hint: this.$t('plan.siren_help') }]
            : [{ key: 'category', type: 'select', label: this.$t('plan.category'), items: categories, hint: this.$t(this.condoStore.isSCI ? 'plan.category_help_sci' : 'plan.category_help') }]),
          { key: 'accept', type: 'checkbox', label: this.$t(terms ? 'plan.accept_terms' : 'plan.accept') }
        ],
        save: ({ category, accept, letters, siren }) => this.call('post', '/order', {
          kind, letters: Number(letters) || 0, total: this.getTotal(kind, letters), category: category || undefined, siren: siren || undefined, accept: accept === true
        })
      })
    },
    async download (order, type) {
      try {
        await ConnectorService.saveInvoice(order, type, this.hoaid)
      } catch (error) {
        this.showError(error)
      }
    },
    async pay ({ provider, recurring }) {
      this.sending = true
      try {
        const { url } = await this.call('post', '/order/' + this.waiting._id + '/pay', { provider, recurring: !!recurring && this.recurring, language: this.$i18n.locale })
        window.location.assign(url)
      } catch (error) {
        this.showError(error)
        this.sending = false
      }
    }
  }
}
</script>

<template>
  <div>
    <div class="d-flex align-center flex-wrap ga-1">
      <slot />
      <PropertyLocality :condoid="condoid" :target="target" />
      <v-btn v-if="canEstimate" variant="text" color="primary" size="small" :icon="!!$slots.default" :loading="busy" :disabled="busy"
        :title="$t('sci.market.calculate')" :aria-label="$t('sci.market.calculate')" @click="load(true)">
        <v-icon icon="mdi-calculator" />
        <span v-if="!$slots.default" class="ms-1">{{ $t('sci.market.calculate') }}</span>
      </v-btn>
    </div>
    <div v-if="canEstimate && started" class="d-flex align-center justify-space-between flex-wrap ga-2 py-2">
      <div aria-live="polite">
        <template v-if="info.summary?.mean">
          <div class="text-body-small text-medium-emphasis">{{ $t(info.summary.count > 1 ? 'sci.market.average' : 'sci.market.single') }}</div>
          <div class="text-title-large font-weight-bold">{{ price }}</div>
        </template>
        <span v-else class="text-body-medium text-medium-emphasis">{{ $t(busy ? 'sci.market.loading' : 'sci.market.none') }}</span>
      </div>
      <v-btn variant="text" color="primary" size="small" :disabled="busy" @click="details">{{ $t('sci.market.details') }}</v-btn>
    </div>
    <v-dialog v-if="canEstimate && started" v-model="open" max-width="730">
      <v-card :loading="busy" :disabled="busy">
        <v-card-title>{{ $t('sci.market.title') }}</v-card-title>
        <v-card-text>
          <p v-if="info.summary?.mean" class="mb-3">{{ $t('sci.market.method', { price, count: info.summary.count }) }}</p>
          <v-list-item v-for="item in info.history" :key="item._id || item.date" :title="$date(item.date) + ' · ' + money(item.price)">
            <span v-if="item.linked">{{ $t('sci.property') }}</span>
            <span v-if="item.lot">{{ $t('sci.linked') }}</span>
            <template v-slot:append>
              <v-btn v-if="lot && item._id" icon="mdi-delete-outline" variant="text" :title="$t('form.remove')" @click="remove(item)" />
            </template>
          </v-list-item>
          <v-btn v-if="lot" variant="text" @click="add">{{ $t('sci.market.add') }}</v-btn>
          <MarketValues v-if="info.results" :building="info.results.building" :income="info.results.yield" :index="index" :dvf="result" :type="type" />
          <template v-if="info.enabled || info.indexed">
            <h4>{{ $t('sci.market.location') }}</h4>
            <v-select :model-value="type" :items="types" :label="$t('sci.type')" @update:model-value="value => select(code, value)" />
            <p v-if="info.enabled" class="my-4">{{ $t('sci.market.help') }}</p>
            <v-text-field :model-value="postcode" maxlength="5" inputmode="numeric" :label="$t('address.postalcode')" @update:model-value="find" />
            <p v-if="towns && !towns.length">{{ $t('sci.market.empty') }}</p>
            <template v-if="towns?.length">
              <v-select :model-value="code" :items="towns" item-value="code" :item-title="town => town.name + ' (' + town.code + ')'" :label="$t('address.city')" @update:model-value="value => select(value, type)" />
              <p v-if="!code">{{ $t('sci.market.choose') }}</p>
              <p v-if="population">{{ $t('sci.market.population', { count: population }) }}</p>

            </template>
            <div v-if="result" class="mt-4">
              <h4>DVF <v-chip size="small">{{ $t('sci.market.townLevel') }}</v-chip></h4>
              <p v-for="period in [result.initial, result.recent].filter(Boolean)" :key="period.to">
                {{ period.from }} → {{ period.to }} · {{ money(period.mean) }}/m² · {{ $t('sci.market.sales', { count: period.count }) }}
              </p>
              <p v-if="result.estimate" class="text-title-large">{{ $t('sci.market.value') }} · {{ money(result.estimate) }} ({{ result.percent }} %)</p>
              <p v-if="result.reason">{{ $t('sci.market.' + result.reason, result) }}</p>
              <p v-if="result.benchmark" class="text-title-medium">{{ $t('sci.market.benchmark', { area: result.area, amount: money(result.benchmark) }) }}</p>
              <a href="https://www.data.gouv.fr/datasets/statistiques-dvf" target="_blank" rel="noopener noreferrer">DVF · data.gouv.fr</a>
            </div>
          </template>
          <p v-if="!info.enabled" class="mt-4">{{ $t('sci.market.off') }}</p>
        </v-card-text>
        <v-card-actions><v-spacer /><v-btn @click="open = false">{{ $t('form.close') }}</v-btn></v-card-actions>
      </v-card>
    </v-dialog>
    <FormDialog v-if="canEstimate && started" ref="dialog" />
  </div>
</template>

<script>
import MarketValues from '@/components/MarketValues.vue'
import PropertyLocality from './PropertyLocality.vue'
import FormDialog from '@/components/FormDialog.vue'
import ConnectorService from '@/services/ConnectorService'
import UIService from '@/services/UIService'

export default {
  name: 'PropertyMarket',
  components: { PropertyLocality, FormDialog, MarketValues },
  props: { condoid: String, target: String, lot: Boolean, canEstimate: { type: Boolean, default: true } },
  data: () => ({ started: false, busy: false, open: false, info: {}, index: null, postcode: '', towns: null, type: null, code: null, result: null }),
  computed: {
    price () {
      return this.info.summary?.mean?.toLocaleString(this.$i18n.locale, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
    },
    types () {
      return ['flat', 'house', 'commercial', 'dwelling'].map(value => ({ value, title: this.$t('sci.market.' + value) }))
    },
    population () {
      return this.towns?.find(item => item.code === this.code)?.population
    }
  },
  methods: {
    money (amount) {
      return amount.toLocaleString(this.$i18n.locale, { style: 'currency', currency: 'EUR' })
    },
    call (method, path = '', body = undefined) {
      return ConnectorService.call(this.condoid, method, '/market/' + this.target + path, body)
    },
    reset () {
      this.towns = this.code = this.result = this.index = null
    },
    async run (task) {
      this.busy = true
      try {
        await task()
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.busy = false
      }
    },
    async details () {
      if (!this.info.summary) await this.load(true)
      if (this.info.summary) this.open = true
    },
    async load (report = false) {
      if (this.busy || !this.canEstimate) return
      this.started = true
      this.busy = true
      try {
        this.info = await this.call('get', '?estimate=1')
        const { summary, type, postcode } = this.info
        this.type = type || null
        this.postcode = postcode || ''
        this.towns = summary.towns || null
        this.code = summary.code || null
        this.result = summary.dvf || null
        this.index = summary.index || null
      } catch (error) {
        this.info = {}
        if (report || this.open) UIService.showRestError(error)
      } finally {
        this.busy = false
      }
    },
    add () {
      this.$refs.dialog.open({
        title: this.$t('sci.market.add'),
        fields: [{ key: 'date', label: this.$t('sci.purchasedate'), type: 'date', required: true }, { key: 'price', label: this.$t('sci.purchaseprice'), type: 'money', required: true }],
        save: values => this.call('post', '/prices', values), saved: () => this.load()
      })
    },
    remove (item) {
      this.$refs.dialog.open({
        title: this.$t('form.remove'), text: this.$date(item.date) + ' · ' + this.money(item.price), confirm: true,
        save: () => this.call('delete', '/prices/' + item._id), saved: () => this.load()
      })
    },
    find (postcode) {
      this.reset()
      this.postcode = (postcode || '').trim()
      if (this.postcode.length === 5) return this.run(() => this.lookup(this.postcode))
    },
    async lookup (postcode) {
      this.reset()
      this.postcode = postcode.trim()
      await this.lookupTown()
      await this.lookupIndex()
    },
    async lookupIndex () {
      if (!this.info.indexed) return
      this.index = null
      try {
        const city = this.towns?.find(town => town.code === this.code)?.name
        this.index = await this.call('post', '/index', { postcode: this.postcode, type: this.type, city })
      } catch {
        this.index = { reason: 'unavailable' }
      }
    },
    async lookupTown () {
      if (!this.info.enabled || !/^\d{5}$/.test(this.postcode)) return
      try {
        this.towns = await this.call('post', '/search', { postcode: this.postcode })
      } catch {
        this.result = { reason: 'unavailable' }
        return
      }
      if (this.towns.length === 1) await this.estimate(this.towns[0].code, this.type)
    },
    select (code, type) {
      this.code = code
      this.type = type
      return this.run(() => Promise.all([this.lookupIndex(), this.estimate(code, type)]))
    },
    async estimate (code, type) {
      Object.assign(this, { code, type, result: null })
      if (!code || !type) return
      try {
        this.result = await this.call('post', '/search', { code, type })
      } catch {
        this.result = { reason: 'unavailable' }
      }
    }
  }
}
</script>

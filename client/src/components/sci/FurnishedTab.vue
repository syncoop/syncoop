<template>
  <v-card>
    <div class="d-flex flex-wrap ga-4 pa-4 align-center">
      <v-select v-model="year" :items="years" :label="$t('sci.year')" density="compact" hide-details max-width="140" @update:model-value="refresh"></v-select>
      <v-chip v-if="data?.exercise" size="small">{{ $t(data.closed ? 'sci.accounts.closed' : 'sci.accounts.estimated') }}</v-chip>
    </div>
    <v-card-text v-if="data && !data.exercise">{{ $t('sci.furnished.noyear') }}</v-card-text>
    <v-card-text v-else-if="data && !data.furnished">{{ $t('sci.furnished.nofurnished') }}</v-card-text>
    <v-card-text v-else-if="data">
      <v-alert v-for="{ key, type, values } in alerts" :key="key" :type="type" variant="tonal" density="compact" class="mb-4">
        {{ $t('sci.furnished.' + key, values || {}) }}
        <v-btn v-if="key === 'noassets'" size="small" variant="text" @click="$emit('assets')">{{ $t('sci.assets.title') }}</v-btn>
      </v-alert>
      <v-row>
        <v-col v-for="option in options" :key="option.key" cols="12" :md="options.length > 1 ? 6 : 12">
          <v-card :variant="option.used ? 'outlined' : 'flat'" :color="option.used ? 'primary' : undefined">
            <v-card-text class="text-high-emphasis">
              <v-chip v-if="option.used" size="small" color="primary" class="mb-2">{{ $t('sci.furnished.used') }}</v-chip>
              <FurnishedResult :result="option.result" />
            </v-card-text>
          </v-card>
        </v-col>
      </v-row>
      <h4 class="text-title-large mt-6 mb-2">{{ $t('sci.owner.owners') }}</h4>
      <p v-if="data.joint" class="text-medium-emphasis mb-2">{{ $t('sci.joint.status', { limit }) }}</p>
      <div v-for="owner in data.owners" :key="owner.associate" class="mb-4">
        <v-table density="compact">
          <tbody>
            <tr class="font-weight-bold"><td>{{ owner.name }} ({{ formatPercent(owner.quota) }})<v-chip v-if="owner.professional" size="small" class="ml-2">LMP</v-chip></td><td></td></tr>
            <tr v-for="[label, value] in getLines(owner)" :key="label"><td>{{ label }}</td><td class="text-right"><MoneyValue :value="value" nomark /></td></tr>
          </tbody>
        </v-table>
        <p class="mt-2">{{ $t('sci.furnished.social_' + owner.state, { limit }) }}</p>
      </div>
      <v-table v-if="data.paid || data.owners.some(({ state }) => state !== 'none')" density="compact">
        <tbody><tr><td>{{ $t('sci.furnished.contributions') }}</td><td class="text-right"><MoneyValue :value="data.paid" nomark /></td></tr></tbody>
      </v-table>
      <p class="text-medium-emphasis mt-4">{{ $t('sci.furnished.notice') }}</p>
    </v-card-text>
  </v-card>
</template>

<script>
import { demo } from '@/demo'
import MoneyValue from '@/components/MoneyValue.vue'
import FurnishedResult from '@/components/sci/FurnishedResult.vue'
import { formatAmount, formatPercent } from '@/plugins/format'
import sci from '@/utils/sci'

/** Both tax regimes of an owner of furnished rentals, side by side. */
export default {
  name: 'FurnishedTab',
  mixins: [sci],
  components: {
    FurnishedResult,
    MoneyValue
  },
  emits: ['assets'],
  data: () => ({
    year: demo.year ?? new Date().getFullYear() - (new Date().getMonth() < 6 ? 1 : 0),
    data: undefined
  }),
  computed: {
    limit () {
      return formatAmount(this.data.limit) + ' €'
    },
    years () {
      if (demo.year) return [demo.year]
      const year = new Date().getFullYear()
      return Array.from({ length: 5 }, (_, index) => year - index)
    },
    options () {
      const { ismicro, micro, real } = this.data
      return [{ key: 'micro', result: micro, used: ismicro }, { key: 'real', result: real, used: !ismicro }].filter(({ result }) => result)
    },
    alerts () {
      const { micro, real, ismicro, closed, owners, joint, assets, unfurnished, reform } = this.data
      const money = value => formatAmount(value) + ' €'
      return [
        reform && { key: 'reform', type: 'warning' },
        unfurnished && { key: 'split', type: 'info' },
        joint && { key: 'joint_micro', type: ismicro ? 'warning' : 'info' },
        micro && !micro.allowed && { key: 'micro_refused', type: ismicro ? 'warning' : 'info' },
        micro?.allowed && micro.over && { key: 'micro_over', type: 'warning', values: { limit: money(micro.limits.limit), tourism: money(micro.limits.tourism) } },
        !closed && real && !assets && { key: 'noassets', type: 'info' },
        owners.some(({ over, professional }) => over && !professional) && { key: 'professional', type: 'warning', values: { limit: this.limit } }
      ].filter(Boolean)
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    formatPercent,
    getLines ({ receipts, taxable, losses, levies }) {
      return [
        [this.$t('sci.joint.receipts'), receipts], [this.$t('sci.joint.result'), taxable],
        ...(losses > 0 ? [[this.$t('sci.joint.losses'), losses]] : []),
        ...(levies ? [[this.$t('sci.furnished.levies', { rate: formatPercent(levies.rate / 100) }), levies.amount]] : [])
      ]
    },
    async refresh () {
      try {
        this.data = await this.get('/furnished/' + this.year)
      } catch (error) {
        this.showError(error)
      }
    }
  }
}
</script>

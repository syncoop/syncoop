<template>
  <v-card v-if="state" class="mt-4">
    <v-card-title>{{ $t('cashbook.simplified') }}</v-card-title>
    <v-card-text>
      <p>{{ $t('cashbook.simplified_help', { maxlots: state.maxlots, maxbudget: money(state.maxbudget) }) }}</p>
      <p class="mt-2">{{ $t('cashbook.simplified_lots', { lots: state.lots, average: state.average === undefined || state.average === null ? $t('cashbook.simplified_unknown') : money(state.average) }) }}</p>
      <v-switch :model-value="state.simplified" :label="$t('cashbook.simplified')" color="primary" :disabled="sending || (!state.eligible && !state.simplified)" hide-details @update:model-value="change"></v-switch>
    </v-card-text>
  </v-card>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import { formatAmount } from '@/plugins/format'
import FundingService from '@/services/FundingService'
import UIService from '@/services/UIService'

export default {
  name: 'SimplifiedAccounts',
  props: {
    condoid: { type: String, required: true }
  },
  data: () => ({
    state: undefined,
    sending: false
  }),
  computed: {
    ...mapStores(useCondoStore)
  },
  mounted: function () {
    this.load()
  },
  methods: {
    money (value) {
      return formatAmount(value) + ' ' + this.condoStore.locale.unit_money_acronym
    },
    async load () {
      try {
        this.state = await FundingService.getEligibility(this.condoid)
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    async change (simplified) {
      this.sending = true
      try {
        await FundingService.setSimplified(this.condoid, simplified)
        this.condoStore.properties.simplified = simplified
      } catch (error) {
        UIService.showRestError(error)
      }
      await this.load()
      this.sending = false
    }
  }
}
</script>

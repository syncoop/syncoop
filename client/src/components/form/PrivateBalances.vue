<template>
  <v-card class="mt-4">
    <v-card-title>{{ $t('balances.title') }}</v-card-title>
    <v-card-text>
      <p>{{ $t('balances.help') }}</p>
      <v-switch :model-value="!!condoStore.properties.privatebalances" :label="$t('balances.private')" color="primary" :disabled="sending" hide-details @update:model-value="change"></v-switch>
    </v-card-text>
  </v-card>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import FundingService from '@/services/FundingService'
import UIService from '@/services/UIService'

/** The managers choose if each co-owner sees what the others owe. */
export default {
  name: 'PrivateBalances',
  props: {
    condoid: { type: String, required: true }
  },
  data: () => ({
    sending: false
  }),
  computed: {
    ...mapStores(useCondoStore)
  },
  methods: {
    async change (enabled) {
      this.sending = true
      try {
        const { privatebalances } = await FundingService.setPrivateBalances(this.condoid, enabled)
        this.condoStore.properties.privatebalances = privatebalances
      } catch (error) {
        UIService.showRestError(error)
      }
      this.sending = false
    }
  }
}
</script>

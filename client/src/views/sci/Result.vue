<template>
  <div>
    <h3 class="text-display-small mb-5">{{ $t('sci.result') }}</h3>
    <v-tabs v-model="tab">
      <v-tab v-if="regime === 'ir'" value="income">{{ $t('sci.income.title') }}</v-tab>
      <v-tab value="accounts">{{ $t('sci.accounts.title') }}</v-tab>
      <v-tab v-if="regime === 'is'" value="assets">{{ $t('sci.assets.title') }}</v-tab>
    </v-tabs>
    <v-tabs-window v-model="tab" class="mt-4">
      <v-tabs-window-item v-if="regime === 'ir'" value="income"><IncomeTab /></v-tabs-window-item>
      <v-tabs-window-item value="accounts"><AccountsTab :key="tab" /></v-tabs-window-item>
      <v-tabs-window-item v-if="regime === 'is'" value="assets"><AssetsTab /></v-tabs-window-item>
    </v-tabs-window>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import AccountsTab from '@/components/sci/AccountsTab.vue'
import AssetsTab from '@/components/sci/AssetsTab.vue'
import IncomeTab from '@/components/sci/IncomeTab.vue'

export default {
  name: 'SCIResult',
  components: {
    AccountsTab,
    AssetsTab,
    IncomeTab
  },
  data: () => ({
    tab: undefined
  }),
  computed: {
    ...mapStores(useCondoStore),
    regime () {
      return this.condoStore.properties.company?.regime
    }
  },
  mounted: function () {
    this.tab = this.$route.query.tab || (this.regime === 'ir' ? 'income' : 'accounts')
  }
}
</script>

<template>
  <div>
    <h3 class="text-headline-large mb-5">{{ $t('sci.result') }}</h3>
    <v-tabs v-model="tab">
      <v-tab v-if="isOwner" value="furnished">{{ $t('sci.furnished.title') }}</v-tab>
      <v-tab v-if="regime === 'ir'" value="income">{{ $t('sci.income.title') }}</v-tab>
      <v-tab value="accounts">{{ $t('sci.accounts.title') }}</v-tab>
      <v-tab v-if="regime !== 'ir'" value="assets">{{ $t('sci.assets.title') }}</v-tab>
      <v-tab v-if="hasForms" value="forms">{{ $t('sci.forms.title') }}</v-tab>
      <v-tab v-if="condoStore.properties.company?.vat" value="vat">{{ $t('sci.vat.title') }}</v-tab>
      <v-tab value="profitability">{{ $t('sci.profitability.title') }}</v-tab>
    </v-tabs>
    <v-tabs-window v-model="tab" class="mt-4">
      <v-tabs-window-item v-if="isOwner" value="furnished"><FurnishedTab @assets="tab = 'assets'" /></v-tabs-window-item>
      <v-tabs-window-item v-if="regime === 'ir'" value="income"><IncomeTab /></v-tabs-window-item>
      <v-tabs-window-item value="accounts"><AccountsTab :key="tab" /></v-tabs-window-item>
      <v-tabs-window-item v-if="regime !== 'ir'" value="assets"><AssetsTab /></v-tabs-window-item>
      <v-tabs-window-item v-if="hasForms" value="forms"><FormsTab /></v-tabs-window-item>
      <v-tabs-window-item value="vat"><VatTab /></v-tabs-window-item>
      <v-tabs-window-item value="profitability"><ProfitabilityTab /></v-tabs-window-item>
    </v-tabs-window>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import AccountsTab from '@/components/sci/AccountsTab.vue'
import AssetsTab from '@/components/sci/AssetsTab.vue'
import FormsTab from '@/components/sci/FormsTab.vue'
import FurnishedTab from '@/components/sci/FurnishedTab.vue'
import IncomeTab from '@/components/sci/IncomeTab.vue'
import ProfitabilityTab from '@/components/sci/ProfitabilityTab.vue'
import VatTab from '@/components/sci/VatTab.vue'

export default {
  name: 'SCIResult',
  components: {
    AccountsTab,
    AssetsTab,
    FormsTab,
    FurnishedTab,
    IncomeTab,
    ProfitabilityTab,
    VatTab
  },
  data: () => ({
    tab: undefined
  }),
  computed: {
    ...mapStores(useCondoStore),
    regime () {
      return this.condoStore.properties.company?.regime
    },
    isOwner () {
      return this.condoStore.isOwner
    },
    /** Nothing to fill in but one amount with the flat rate. */
    hasForms () {
      return this.regime === 'is' || (this.isOwner && !this.condoStore.properties.company.micro)
    }
  },
  mounted: function () {
    this.tab = this.$route.query.tab || ({ ir: 'income', bic: 'furnished' }[this.regime] || 'accounts')
  }
}
</script>

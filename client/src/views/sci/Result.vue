<template>
  <div>
    <h3 class="text-headline-large mb-5">{{ $t('sci.result') }}</h3>
    <v-tabs v-model="tab">
      <v-tab v-if="isOwner && kinds.furnished" value="furnished">{{ $t('sci.furnished.title') }}</v-tab>
      <v-tab v-if="hasIncome" value="income">{{ $t('sci.income.title') }}</v-tab>
      <v-tab value="accounts">{{ $t('sci.accounts.title') }}</v-tab>
      <v-tab v-if="regime !== 'ir'" value="assets">{{ $t('sci.assets.title') }}</v-tab>
      <v-tab v-if="hasForms" value="forms">{{ $t('sci.forms.title') }}</v-tab>
      <v-tab v-if="!isExample && condoStore.properties.company?.vat" value="vat">{{ $t('sci.vat.title') }}</v-tab>
      <v-tab v-if="regime !== 'is'" value="gains">{{ $t('sci.gains.title') }}</v-tab>
      <v-tab value="profitability">{{ $t('sci.profitability.title') }}</v-tab>
    </v-tabs>
    <v-tabs-window v-model="tab" class="mt-4">
      <v-tabs-window-item v-if="isOwner && kinds.furnished" value="furnished"><FurnishedTab @assets="tab = 'assets'" /></v-tabs-window-item>
      <v-tabs-window-item v-if="hasIncome" value="income"><IncomeTab /></v-tabs-window-item>
      <v-tabs-window-item value="accounts"><AccountsTab :key="tab" /></v-tabs-window-item>
      <v-tabs-window-item v-if="regime !== 'ir'" value="assets"><AssetsTab /></v-tabs-window-item>
      <v-tabs-window-item v-if="hasForms" value="forms"><FormsTab /></v-tabs-window-item>
      <v-tabs-window-item v-if="condoStore.properties.company?.vat" value="vat"><VatTab /></v-tabs-window-item>
      <v-tabs-window-item v-if="regime !== 'is'" value="gains"><GainsTab /></v-tabs-window-item>
      <v-tabs-window-item value="profitability"><ProfitabilityTab /></v-tabs-window-item>
    </v-tabs-window>
  </div>
</template>

<script>
import { profile } from '@/demo'
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import AccountsTab from '@/components/sci/AccountsTab.vue'
import AssetsTab from '@/components/sci/AssetsTab.vue'
import FormsTab from '@/components/sci/FormsTab.vue'
import FurnishedTab from '@/components/sci/FurnishedTab.vue'
import GainsTab from '@/components/sci/GainsTab.vue'
import IncomeTab from '@/components/sci/IncomeTab.vue'
import ProfitabilityTab from '@/components/sci/ProfitabilityTab.vue'
import VatTab from '@/components/sci/VatTab.vue'
import SCIService from '@/services/SCIService'
import UIService from '@/services/UIService'

export default {
  name: 'SCIResult',
  components: {
    AccountsTab,
    AssetsTab,
    FormsTab,
    FurnishedTab,
    GainsTab,
    IncomeTab,
    ProfitabilityTab,
    VatTab
  },
  data: () => ({
    tab: undefined,
    kinds: { furnished: false, bare: false } // Of the rentals
  }),
  computed: {
    isExample () { return !!profile },
    ...mapStores(useCondoStore),
    regime () {
      return this.condoStore.properties.company?.regime
    },
    isOwner () {
      return this.condoStore.isOwner
    },
    /** Nothing to fill in but one amount with the flat rate. */
    hasForms () {
      return this.regime === 'is' || (this.isOwner && this.kinds.furnished && !this.condoStore.properties.company.micro)
    },
    hasIncome () {
      return this.regime === 'ir' || (this.isOwner && this.kinds.bare)
    }
  },
  watch: {
    // A link to another tab of the same page
    '$route.query.tab' (tab) {
      if (tab) {
        this.tab = tab
      }
    }
  },
  mounted: async function () {
    try {
      if (this.isOwner) {
        this.kinds = (await SCIService.get(this.$route.params.condoid, '/overview')).kinds
      }
    } catch (error) {
      UIService.showRestError(error)
    }
    this.tab = this.$route.query.tab || ({ ir: 'income', bic: this.kinds.furnished ? 'furnished' : 'income' }[this.regime] || 'accounts')
  }
}
</script>

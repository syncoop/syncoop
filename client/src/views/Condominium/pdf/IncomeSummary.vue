<template>
  <div v-if="income" id="taxsummary" class="bg-white pa-8">
    <h1 class="text-headline-large mb-2">{{ $t('sci.income.title') }} {{ income.year }}</h1>
    <p class="mb-6"><strong>{{ condoStore.properties.name }}</strong><template v-if="condoStore.properties.company?.siren"> - SIREN {{ condoStore.properties.company.siren }}</template></p>
    <TaxSummary :income="income" />
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import TaxSummary from '@/components/sci/TaxSummary.vue'
import SCIService from '@/services/SCIService'
import UIService from '@/services/UIService'

export default {
  name: 'IncomeSummary',
  components: {
    TaxSummary
  },
  data: () => ({
    income: undefined
  }),
  computed: {
    ...mapStores(useCondoStore)
  },
  mounted: function () {
    SCIService.get(this.$route.params.condoid, '/income/' + this.$route.params.year).then((income) => {
      this.income = income
    }, UIService.showRestError)
  }
}
</script>

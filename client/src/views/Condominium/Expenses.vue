<template>
  <div>
    <h3 class="text-headline-large mb-5">{{ $t('menu.expenses') }}</h3>
    <v-tabs v-model="tab" show-arrows>
      <v-tab value="expenses">
        {{ $t('expense.title') }}
      </v-tab>
      <v-tab v-if="showReviews" value="reviews">{{ $t('expense.reviews') }}</v-tab>
      <v-tab value="budgets">
        {{ $t('budget.title') }}
      </v-tab>
      <v-tab value="fundings">
        {{ $t('funding.title') }}
      </v-tab>
    </v-tabs>
    <v-tabs-window v-model="tab">
      <v-tabs-window-item value="expenses">
        <Expenses :key="revision" :condoid="$route.params.condoid" :readOnly="!condoStore.hasWritePermission" />
      </v-tabs-window-item>
      <v-tabs-window-item v-if="showReviews" value="reviews">
        <ExpenseReviews v-if="tab === 'reviews'" :key="condoStore.id" @recorded="revision++" />
      </v-tabs-window-item>
      <v-tabs-window-item value="budgets">
        <Budgets :condoid="$route.params.condoid" :readOnly="!condoStore.hasWritePermission" />
      </v-tabs-window-item>
      <v-tabs-window-item value="fundings">
        <Fundings :condoid="$route.params.condoid" :readOnly="!condoStore.hasWritePermission" />
      </v-tabs-window-item>
    </v-tabs-window>
  </div>
</template>
<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import ExpenseReviews from '@/components/ExpenseReviews.vue'
import Expenses from '@/components/Expenses.vue'
import Budgets from '@/components/Budgets.vue'
import Fundings from '@/components/Fundings.vue'

export default {
  data () {
    return { revision: 0, tab: this.$route.query.tab === 'reviews' && useCondoStore().properties.invoiceReviews ? 'reviews' : 'expenses' }
  },
  watch: {
    '$route.query.tab' (value) {
      if (value === 'reviews' && this.showReviews) this.tab = value
    }
  },
  components: {
    ExpenseReviews,
    Expenses,
    Budgets,
    Fundings
  },
  computed: {
    ...mapStores(useCondoStore),
    showReviews () {
      return this.condoStore.properties.invoiceReviews && (this.condoStore.canAudit || this.condoStore.properties.refs?.reviewCouncil || this.$route.query.tab === 'reviews')
    }
  }
}
</script>

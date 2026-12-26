<template>
  <div>
    <h3 class="text-headline-large mb-5">{{ $t('menu.expenses') }}</h3>
    <v-tabs v-model="tab">
      <v-tab value="expenses">
        {{ $t('expense.title') }}
      </v-tab>
      <v-tab value="budgets">
        {{ $t('budget.title') }}
      </v-tab>
      <v-tab value="fundings">
        {{ $t('funding.title') }}
      </v-tab>
    </v-tabs>
    <v-tabs-window v-model="tab">
      <v-tabs-window-item value="expenses">
        <Expenses :condoid="$route.params.condoid" :readOnly="!condoStore.hasWritePermission" />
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
import Expenses from '@/components/Expenses.vue'
import Budgets from '@/components/Budgets.vue'
import Fundings from '@/components/Fundings.vue'

export default {
  data: () => ({
    tab: 'expenses'
  }),
  components: {
    Expenses,
    Budgets,
    Fundings
  },
  computed: {
    ...mapStores(useCondoStore)
  }
}
</script>

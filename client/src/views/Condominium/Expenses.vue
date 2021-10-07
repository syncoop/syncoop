<template>
  <div>
    <v-tabs>
      <v-tab href="#expenses">
        {{ $t('expense.title') }}
      </v-tab>
      <v-tab-item id="expenses" key="expenses">
        <Expenses :condoid="$route.params.condoid" :readOnly="!$store.getters['condo/hasWritePermission']" />
      </v-tab-item>
      <v-tab href="#budgets">
        {{ $t('budget.title') }}
      </v-tab>
      <v-tab-item id="budgets" key="budgets">
        <Budgets :condoid="$route.params.condoid" :readOnly="!$store.getters['condo/hasWritePermission']" />
      </v-tab-item>
    </v-tabs>
  </div>
</template>
<script>
import Expenses from '@/components/Expenses.vue'
import Budgets from '@/components/Budgets.vue'

export default {
  components: {
    Expenses,
    Budgets
  }
}
</script>

<template>
  <div>
    <BudgetForm :condoid="$route.params.condoid" :budgetid="$route.params.budgetid" />
  </div>
</template>

<script>
import BudgetForm from '../../components/form/BudgetForm.vue'

export default {
  name: 'Budget',
  components: {
    BudgetForm
  }
}
</script>

<template>
  <div>
    <BudgetForm :condoid="$route.params.condoid" />
  </div>
</template>

<script>
import BudgetForm from '../../components/form/BudgetForm.vue'

export default {
  name: 'CreateBudget',
  components: {
    BudgetForm
  }
}
</script>

<template>
  <div>
    <ExpenseForm :condoid="$route.params.condoid" :expenseid="$route.params.expenseid" />
  </div>
</template>

<script>
import ExpenseForm from '../../components/form/ExpenseForm.vue'

export default {
  name: 'Expense',
  components: {
    ExpenseForm
  }
}
</script>

<template>
  <div>
    <ExpenseForm :condoid="$route.params.condoid" />
  </div>
</template>

<script>
import ExpenseForm from '../../components/form/ExpenseForm.vue'

export default {
  name: 'CreateExpense',
  components: {
    ExpenseForm
  }
}
</script>

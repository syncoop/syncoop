<template>
  <div>
    <AccountingExerciseForm :condoid="$route.params.condoid" :exercise="exercise" />
  </div>
</template>

<script>
import AccountingExerciseForm from '../../components/form/AccountingExerciseForm.vue'

export default {
  name: 'CreateAccountingExercise',
  data: () => ({
    exercise: {}
  }),
  components: {
    AccountingExerciseForm
  }
}
</script>

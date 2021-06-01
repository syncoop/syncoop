<template>
  <div>
    <v-tabs>
      <v-tab href="#properties">
        {{ $t('form.properties') }}
      </v-tab>
      <v-tab-item id="properties" key="properties">
        <AccountingExerciseForm :condoid="$route.params.condoid" :exercise="exercise" update="true" />
      </v-tab-item>
    </v-tabs>
    <v-snackbar v-model="showError">{{ latestError }}</v-snackbar>
  </div>
</template>

<script>
import AccountingExerciseForm from '../../components/form/AccountingExerciseForm.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'Estate',
  components: {
    AccountingExerciseForm
  },
  data: () => ({
    exercise: {},
    showError: false,
    latestError: null
  }),
  mounted: function () {
    CondominiumService.getAccountingExercise(this.$route.params.condoid, this.$route.params.exerciseid).then(
      (exercise) => {
        this.exercise = exercise
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  }
}
</script>

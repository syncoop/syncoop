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
  </div>
</template>

<script>
import AccountingExerciseForm from '../../components/form/AccountingExerciseForm.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'Estate',
  components: {
    AccountingExerciseForm
  },
  data: () => ({
    exercise: {}
  }),
  mounted: function () {
    CondominiumService.getAccountingExercise(this.$route.params.condoid, this.$route.params.exerciseid).then(
      (exercise) => {
        this.exercise = exercise
      },
      UIService.showRestError
    )
  }
}
</script>

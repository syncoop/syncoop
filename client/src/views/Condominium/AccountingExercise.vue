<template>
  <div>
    <v-tabs v-model="tab">
      <v-tab value="properties">
        {{ $t('form.properties') }}
      </v-tab>
    </v-tabs>
    <v-tabs-window v-model="tab">
      <v-tabs-window-item value="properties">
        <AccountingExerciseForm :condoid="$route.params.condoid" :exercise="exercise" update="true" />
      </v-tabs-window-item>
    </v-tabs-window>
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
    tab: 'properties',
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

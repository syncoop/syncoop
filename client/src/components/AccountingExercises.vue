<template>
  <v-layout row wrap child-flex justify-space-around>
    <v-flex xs12 sm5 v-for="exercise in exercises" :key="exercise._id" class="ma-5">
      <v-card height="100%" :color="getExerciseColor(exercise.state)">
        <div class="d-flex flex-no-wrap justify-space-between">
          <div>
            <v-card-title>{{ exercise.label }}</v-card-title>
            <v-card-subtitle>
              {{ $t('accounting.fromdate') }} {{ new Date(exercise.fromdate).toLocaleDateString() }}
              {{ $t('accounting.todate') }} {{ new Date(exercise.todate).toLocaleDateString() }}
            </v-card-subtitle>
          </div>
        </div>
        <v-card-actions>
          <v-btn @click="$router.push('/condominium/' + condoid + '/accounting/exercise/' + exercise._id)" text>{{ $t('form.browse') }}</v-btn>
          <v-btn @click="$router.push('/condominium/' + condoid + '/accounting/exercise/' + exercise._id + '/edit')" text>{{ $t('form.edit') }}</v-btn>
          <AccountingExerciseStateButtons :condoid="condoid" :exercise="exercise" /><br />
        </v-card-actions>
      </v-card>
    </v-flex>
    <v-flex xs12 sm5 class="ma-5">
      <v-card height="100%">
        <div class="d-flex flex-no-wrap justify-space-between">
          <div>
            <v-card-title>{{ $t('accounting.exercise.new.title') }}</v-card-title>
          </div>
        </div>
        <v-card-text>
          {{ $t('accounting.exercise.new.description') }}
        </v-card-text>
        <v-card-actions>
          <v-btn @click="$router.push('/condominium/' + condoid + '/accounting/exercise/create')" text>{{ $t('form.create') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-flex>
    <v-snackbar v-model="showError">{{ latestError }}</v-snackbar>
  </v-layout>
</template>
<script>
import AccountingExerciseStateButtons from '@/components/AccountingExerciseStateButtons.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  components: {
    AccountingExerciseStateButtons
  },
  props: ['condoid'],
  data: () => ({
    showError: false,
    latestError: null,
    exercises: []
  }),
  mounted: function () {
    CondominiumService.getAccountingExercises(this.condoid).then(
      (exercises) => {
        this.exercises = exercises
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  },
  methods: {
    getExerciseColor (state) {
      const colors = []
      if (state === 'opened') {
        colors.push('success')
      } else if (state === 'closed') {
        colors.push('grey')
      } else if (state === 'canceled') {
        colors.push('error')
      }
      colors.push('lighten-3')
      return colors.join(' ')
    }
  }
}
</script>

<template>
  <v-row justify="space-around">
    <v-col cols="12" sm="5" v-for="exercise in exercises" :key="exercise._id">
      <v-card height="100%" :color="getExerciseColor(exercise.state)">
        <div class="d-flex flex-nowrap justify-space-between">
          <div>
            <v-card-title>{{ exercise.label }}</v-card-title>
            <v-card-subtitle>
              {{ $t('accounting.fromdate') }} {{ $date(exercise.fromdate) }}
              {{ $t('accounting.todate') }} {{ $date(exercise.todate) }}
            </v-card-subtitle>
          </div>
        </div>
        <v-card-actions>
          <v-btn @click="$router.push('/condominium/' + condoid + '/accounting/exercise/' + exercise._id)" variant="text">{{ $t('form.browse') }}</v-btn>
          <v-btn @click="$router.push('/condominium/' + condoid + '/accounting/exercise/' + exercise._id + '/edit')" variant="text" v-if="!readOnly && !condoStore.isSCI">{{ $t('form.edit') }}</v-btn>
          <AccountingExerciseStateButtons :condoid="condoid" :exercise="exercise" v-if="!readOnly && !condoStore.isSCI" />
        </v-card-actions>
      </v-card>
    </v-col>
    <v-col cols="12" sm="5" v-if="!readOnly && !condoStore.isSCI">
      <v-card height="100%">
        <div class="d-flex flex-nowrap justify-space-between">
          <div>
            <v-card-title>{{ $t('accounting.exercise.new.title') }}</v-card-title>
          </div>
        </div>
        <v-card-text>
          {{ $t('accounting.exercise.new.description') }}
        </v-card-text>
        <v-card-actions>
          <v-btn @click="$router.push('/condominium/' + condoid + '/accounting/exercise/create')" variant="text">{{ $t('form.create') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-col>
  </v-row>
</template>
<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import AccountingExerciseStateButtons from '@/components/AccountingExerciseStateButtons.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  components: {
    AccountingExerciseStateButtons
  },
  props: ['condoid', 'readOnly'],
  data: () => ({
    exercises: []
  }),
  // The years of an SCI follow each other, and are closed from its results
  computed: {
    ...mapStores(useCondoStore)
  },
  mounted: function () {
    CondominiumService.getAccountingExercises(this.condoid).then(
      (exercises) => {
        this.exercises = exercises
      },
      UIService.showRestError
    )
  },
  methods: {
    getExerciseColor (state) {
      const colors = {
        opened: 'green-lighten-3',
        closed: 'grey-lighten-3',
        canceled: 'red-lighten-3'
      }
      return colors[state]
    }
  }
}
</script>

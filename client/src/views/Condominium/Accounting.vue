<template>
  <div>
    <h5 class="v-heading text-h5 mb-5">{{ $t('menu.accounting') }} - {{ exercise.label }}</h5>
    <v-tabs>
      <v-tab href="#accounts" v-if="exerciseid !== undefined">
        {{ $t('accounting.accounts') }}
      </v-tab>
      <v-tab-item id="accounts" key="accounts">
        <AccountingAccounts :condoid="$route.params.condoid" :exerciseid="exerciseid" />
      </v-tab-item>

      <v-tab href="#entries" v-if="exerciseid !== undefined">
        {{ $t('accounting.entries') }}
      </v-tab>
      <v-tab-item id="entries" key="entries">
        <AccountingEntries :condoid="$route.params.condoid" :exerciseid="exerciseid" />
      </v-tab-item>

      <v-tab href="#sheets" v-if="exerciseid !== undefined">
        {{ $t('accounting.sheets') }}
      </v-tab>
      <v-tab-item id="sheets" key="sheets">
        <v-flex xs12>
          <v-btn @click="$router.push('/pdf/condominium/' + $route.params.condoid + '/accounting/exercise/' + exercise._id + '/ledger')" text>{{ $t('accounting.ledger') }}</v-btn>
          <v-btn @click="$router.push('/pdf/condominium/' + $route.params.condoid + '/accounting/exercise/' + exercise._id + '/balance')" text>{{ $t('accounting.balance.title') }}</v-btn>
        </v-flex>
      </v-tab-item>

      <v-tab href="#exercise">
        {{ $t('accounting.exercise.title') }}
      </v-tab>
      <v-tab-item id="exercise" key="exercise">
        <AccountingExercises :condoid="$route.params.condoid" />
      </v-tab-item>
    </v-tabs>

    <v-snackbar v-model="showError">{{ latestError }}</v-snackbar>
  </div>
</template>

<script>
import AccountingEntries from '../../components/AccountingEntries.vue'
import AccountingAccounts from '../../components/AccountingAccounts.vue'
import AccountingExercises from '../../components/AccountingExercises.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'Accounting',
  components: {
    AccountingEntries,
    AccountingAccounts,
    AccountingExercises
  },
  data: () => ({
    exerciseid: undefined,
    exercise: {},
    showError: false,
    latestError: null
  }),
  beforeRouteUpdate (to, from, next) {
    this.updateExercise(to)
  },
  mounted: function () {
    this.updateExercise(this.$route)
  },
  methods: {
    updateExercise (route) {
      this.exerciseid = route.params.exerciseid
      if (this.exerciseid) {
        CondominiumService.getExercise(this.exerciseid).then(
          (exercise) => {
            this.exercise = exercise
          },
          error => {
            this.showError = true
            this.latestError = error
          }
        )
      } else {
        CondominiumService.getCurrentExercise(route.params.condoid).then(
          (exercise) => {
            this.exercise = exercise
            this.exerciseid = exercise._id
          },
          error => {
            this.showError = true
            this.latestError = error
          }
        )
      }
    }
  }
}
</script>

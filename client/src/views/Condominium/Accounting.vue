<template>
  <div>
    <div class="d-flex flex-wrap align-center justify-space-between ga-2 mb-5">
      <h5 class="text-headline-small">{{ $t('menu.accounting') }} - {{ exercise.label }}</h5>
      <v-btn v-if="exerciseid !== undefined" color="primary" prepend-icon="mdi-scale-balance" :to="condoStore.getStatementsLink(exerciseid)">{{ $t('books.sheet') }}</v-btn>
    </div>
    <v-tabs v-model="tab">
      <v-tab value="accounts" v-if="exerciseid !== undefined">
        {{ $t('accounting.accounts') }}
      </v-tab>
      <v-tab value="entries" v-if="exerciseid !== undefined">
        {{ $t('accounting.entries') }}
      </v-tab>
      <v-tab value="sheets" v-if="exerciseid !== undefined">
        {{ $t('accounting.sheets') }}
      </v-tab>
      <v-tab value="exercise">
        {{ $t('accounting.exercise.title') }}
      </v-tab>
    </v-tabs>
    <v-tabs-window v-model="tab">
      <v-tabs-window-item value="accounts" v-if="exerciseid !== undefined">
        <AccountingAccounts :key="exerciseid" :condoid="$route.params.condoid" :exerciseid="exerciseid" />
      </v-tabs-window-item>
      <v-tabs-window-item value="entries" v-if="exerciseid !== undefined">
        <AccountingEntries :key="exerciseid" :condoid="$route.params.condoid" :exerciseid="exerciseid" :readOnly="!condoStore.hasWritePermission" />
      </v-tabs-window-item>
      <v-tabs-window-item value="sheets" v-if="exerciseid !== undefined">
        <div class="w-100">
          <v-btn @click="$router.push('/pdf/condominium/' + $route.params.condoid + '/accounting/exercise/' + exercise._id + '/ledger')" variant="text">{{ $t('accounting.ledger') }}</v-btn>
          <v-btn @click="$router.push('/pdf/condominium/' + $route.params.condoid + '/accounting/exercise/' + exercise._id + '/balance')" variant="text">{{ $t('accounting.trialbalance') }}</v-btn>
          <AccountingExport v-if="condoStore.canAudit || !condoStore.properties.privatebalances" :condoid="$route.params.condoid" :exerciseid="exerciseid" />
          <v-btn :to="condoStore.getStatementsLink(exerciseid)" variant="text">{{ $t('books.sheet') }}</v-btn>
        </div>
      </v-tabs-window-item>
      <v-tabs-window-item value="exercise">
        <AccountingExercises :condoid="$route.params.condoid" :readOnly="!condoStore.hasWritePermission" />
      </v-tabs-window-item>
    </v-tabs-window>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import AccountingExport from '@/components/AccountingExport.vue'
import AccountingEntries from '../../components/AccountingEntries.vue'
import AccountingAccounts from '../../components/AccountingAccounts.vue'
import AccountingExercises from '../../components/AccountingExercises.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'Accounting',
  components: {
    AccountingExport,
    AccountingEntries,
    AccountingAccounts,
    AccountingExercises
  },
  data: () => ({
    tab: undefined,
    exerciseid: undefined,
    exercise: {}
  }),
  computed: {
    ...mapStores(useCondoStore)
  },
  mounted: function () {
    this.updateExercise(this.$route)
  },
  methods: {
    updateExercise (route) {
      this.exerciseid = route.params.exerciseid
      if (this.exerciseid) {
        this.tab = 'accounts'
        CondominiumService.getAccountingExercise(route.params.condoid, this.exerciseid).then(
          (exercise) => {
            this.exercise = exercise
          },
          UIService.showRestError
        )
      } else {
        CondominiumService.getCurrentExercise(route.params.condoid).then(
          (exercise) => {
            this.exercise = exercise
            this.exerciseid = exercise._id
            this.tab = 'accounts'
          },
          UIService.showRestError
        )
      }
    }
  }
}
</script>

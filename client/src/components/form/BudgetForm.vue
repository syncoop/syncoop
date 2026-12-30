<template>
  <div class="w-100">
    <v-form @submit.prevent="$validated($event, onSubmit)">
      <v-card>
        <v-row>
          <v-col>
            <v-card-title>{{ $t('budget.title') }}</v-card-title>

            <v-card-text>
              <v-text-field v-model="budget.label" :disabled="sending" :label="$t('budget.label')"
                :rules="$rules('required', $t('budget.label'))" required></v-text-field>
              <v-select v-model="budget.type" :label="$t('budget.type')"
                :items="budgetTypes" item-title="label" item-value="value" :rules="$rules('required', $t('budget.type'))"></v-select>
              <v-text-field type="number" min="0" v-model="budget.amount" :disabled="sending" :label="$t('budget.amount')"
                :rules="$rules('required', $t('budget.amount'))" required :prefix="locale.unit_money_acronym"></v-text-field>
              <v-text-field v-if="budget.type === 'exceptional'" type="date" :model-value="budget.votedate" :disabled="sending"
                :label="$t('books.voteDate')" clearable @update:model-value="budget.votedate = $event || null"></v-text-field>
              <v-expansion-panels multiple v-model="panel">
                <v-expansion-panel key="0">
                  <v-expansion-panel-title>{{ $t('expense.division.title') }}</v-expansion-panel-title>
                  <v-expansion-panel-text>
                    <Division :condoid="condoid" :division="budget.division" />
                  </v-expansion-panel-text>
                </v-expansion-panel>
              </v-expansion-panels>
            </v-card-text>
          </v-col>
          <v-col v-if="history.length > 0">
            <v-card
              class="mx-auto text-center"
              color="primary"
              dark
              max-width="400"
            >
              <v-card-text>
                <v-sheet color="rgba(0, 0, 0, .12)">
                  <v-sparkline
                    :model-value="getAmountHistory"
                    show-labels
                    color="rgba(255, 255, 255, .7)"
                    height="100"
                    padding="24"
                    stroke-linecap="round"
                    smooth
                  >
                    <template v-slot:label="item">
                      {{ formatAmount(item.value) }} {{ locale.unit_money_acronym }}
                    </template>
                  </v-sparkline>
                </v-sheet>
              </v-card-text>

              <v-card-text>
                <div class="text-headline-small font-weight-thin">
                  {{ $t('budget.history') }}
                </div>
                <div v-for="year in history" :key="year.exercise">{{ year.label }}: <MoneyValue :value="year.amount" nomark /></div>
              </v-card-text>
            </v-card>
          </v-col>
        </v-row>

        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

        <v-card-text v-if="budget.finished"><v-alert type="info" variant="tonal">{{ $t('books.finished', { date: $date(budget.finished) }) }}</v-alert></v-card-text>

        <v-card-actions>
          <v-btn type="submit" :disabled="sending" color="primary" v-if="!budgetid" variant="text">{{ $t('form.create') }}</v-btn>
          <v-btn type="submit" :disabled="sending" color="primary" v-if="budgetid && !budget.finished" variant="text">{{ $t('form.update.button') }}</v-btn>
        </v-card-actions>
      </v-card>

      <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
    </v-form>
    <GenericDeleteButton @delete="onFinish" v-if="budgetid && budget.type === 'exceptional' && !budget.finished" :disabled="sending" :label="$t('books.finish')" :text="$t('books.finish_text')" />
    <GenericDeleteButton @delete="onDelete" v-if="budgetid && !budget.finished" />
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import { formatAmount } from '@/plugins/format'
import MoneyValue from '../MoneyValue.vue'
import Division from './Division.vue'
import GenericDeleteButton from './GenericDeleteButton.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'Budget',
  components: {
    Division,
    MoneyValue,
    GenericDeleteButton
  },
  props: ['condoid', 'budgetid'],
  data: () => ({
    showSuccess: false,
    sending: false,
    locale: {},
    panel: [0],
    budget: {
      type: 'exceptional',
      history: [],
      division: {
        type: 'fraction'
      }
    },
    budgetTypes: [],
    exercises: [],
    showHistory: false
  }),
  mounted: function () {
    this.budgetTypes = [
      { label: this.$t('budget.type_regular'), value: 'regular' },
      { label: this.$t('budget.type_exceptional'), value: 'exceptional' },
      { label: this.$t('budget.type_worksfund'), value: 'worksfund' }
    ]

    this.locale = this.condoStore.locale

    if (this.budgetid) {
      CondominiumService.getBudget(this.condoid, this.budgetid).then(
        (budget) => {
          this.budget = budget
        },
        UIService.showRestError
      )
      CondominiumService.getAccountingExercises(this.condoid).then(
        (exercises) => {
          this.exercises = exercises
        },
        UIService.showRestError
      )
    }
  },
  computed: {
    ...mapStores(useCondoStore),
    /** Amounts of the closed accounting years, in their order */
    history () {
      return (this.budget.history || []).map(({ exercise, amount }) => {
        const { label, fromdate } = this.exercises.find(e => e._id === exercise) || {}
        return { exercise, amount, label: label || this.$t('form.unknown'), fromdate: fromdate || '' }
      }).sort((a, b) => a.fromdate.localeCompare(b.fromdate))
    },
    getAmountHistory () {
      const amounts = this.history.map(h => h.amount)
      amounts.push(parseFloat(this.budget.amount))
      return amounts
    }
  },
  methods: {
    formatAmount,
    onSubmit () {
      this.showSuccess = false
      this.sending = true

      if (this.budgetid) {
        CondominiumService.updateBudget(this.condoid, this.budgetid, this.budget).then(
          () => {
            this.showSuccess = true
            this.sending = false
          },
          error => {
            UIService.showRestError(error, this.$t('error.form.update'))
            this.sending = false
          }
        )
      } else {
        CondominiumService.createBudget(this.condoid, this.budget).then(
          (budget) => {
            this.$router.push('/condominium/' + this.condoid + '/expenses')
          },
          error => {
            UIService.showRestError(error)
            this.sending = false
          }
        )
      }
    },
    onFinish () {
      this.sending = true
      CondominiumService.finishWorks(this.condoid, this.budgetid).then(
        ({ finished }) => {
          this.budget.finished = finished
        },
        UIService.showRestError
      ).finally(() => {
        this.sending = false
      })
    },
    onDelete () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      CondominiumService.deleteBudget(this.condoid, this.budget._id).then(
        () => {
          this.$router.push('/condominium/' + this.condoid + '/expenses')
        },
        error => {
          UIService.showRestError(error)
          this.sending = false
        }
      )
    }
  }
}
</script>

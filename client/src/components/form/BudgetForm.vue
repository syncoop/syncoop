<template>
  <v-flex xs12>
    <validation-observer v-slot="{ handleSubmit }">
      <form @submit.prevent="handleSubmit(onSubmit)">
        <v-card>
          <v-row>
            <v-col>
              <v-card-title>{{ $t('budget.title') }}</v-card-title>

              <v-card-text>
                <validation-provider :name="$t('budget.label')" rules="required" v-slot="{ errors }">
                  <v-text-field v-model="budget.label" :disabled="sending" :label="$t('budget.label')"
                    :error-messages="errors" required></v-text-field>
                </validation-provider>
                <validation-provider :name="$t('budget.type')" rules="required" v-slot="{ errors }">
                  <v-select v-model="budget.type" :label="$t('budget.type')"
                    :items="budgetTypes" item-text="label" item-value="value" :error-messages="errors"></v-select>
                </validation-provider>
                <validation-provider :name="$t('budget.amount')" rules="required" v-slot="{ errors }">
                  <v-text-field type="number" min="0" v-model="budget.amount" :disabled="sending" :label="$t('budget.amount')"
                    :error-messages="errors" required :prefix="locale.unit_money_acronym"></v-text-field>
                </validation-provider>
                <v-expansion-panels multiple v-model="panel">
                  <v-expansion-panel key="0">
                    <v-expansion-panel-header>{{ $t('expense.division.title') }}</v-expansion-panel-header>
                    <v-expansion-panel-content>
                      <Division :condoid="condoid" :division="budget.division" />
                    </v-expansion-panel-content>
                  </v-expansion-panel>
                </v-expansion-panels>
              </v-card-text>
            </v-col>
            <v-col v-if="budget.type === 'regular' && budget.history.length > 0">
              <v-card
                class="mx-auto text-center"
                color="primary"
                dark
                max-width="400"
              >
                <v-card-text>
                  <v-sheet color="rgba(0, 0, 0, .12)">
                    <v-sparkline
                      :value="getAmountHistory"
                      color="rgba(255, 255, 255, .7)"
                      height="100"
                      padding="24"
                      stroke-linecap="round"
                      smooth
                    >
                      <template v-slot:label="item">
                        {{ item.value }} {{ locale.unit_money_acronym }}
                      </template>
                    </v-sparkline>
                  </v-sheet>
                </v-card-text>

                <v-card-text>
                  <div class="text-h5 font-weight-thin">
                    {{ $t('budget.history') }}
                  </div>
                </v-card-text>
              </v-card>
            </v-col>
          </v-row>

          <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

          <v-card-actions>
            <v-btn type="submit" :disabled="sending" color="primary" v-if="!budgetid" text>{{ $t('form.create') }}</v-btn>
            <v-btn type="submit" :disabled="sending" color="primary" v-if="budgetid" text>{{ $t('form.update.button') }}</v-btn>
          </v-card-actions>
        </v-card>

        <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
        <v-snackbar v-model="showError">{{ $t('error.form.update') }}<br />{{ latestError }}</v-snackbar>
      </form>
    </validation-observer>
    <GenericDeleteButton @delete="onDelete" v-if="budgetid" />
  </v-flex>
</template>

<script>
import Division from './Division.vue'
import GenericDeleteButton from './GenericDeleteButton.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'Budget',
  components: {
    Division,
    GenericDeleteButton
  },
  props: ['condoid', 'budgetid'],
  data: () => ({
    showSuccess: false,
    showError: false,
    latestError: null,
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
    showHistory: false
  }),
  mounted: function () {
    this.budgetTypes = [
      { label: this.$t('budget.type_regular'), value: 'regular' },
      { label: this.$t('budget.type_exceptional'), value: 'exceptional' }
    ]

    this.locale = this.$store.state.condo.locale

    if (this.budgetid) {
      CondominiumService.getBudget(this.condoid, this.budgetid).then(
        (budget) => {
          this.budget = budget
        },
        error => {
          this.showError = true
          this.latestError = error
        }
      )
    }
  },
  computed: {
    getAmountHistory () {
      const amounts = this.budget.history.map(h => h.amount)
      amounts.push(parseFloat(this.budget.amount))
      return amounts
    }
  },
  methods: {
    onSubmit () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      if (this.budgetid) {
        CondominiumService.updateBudget(this.condoid, this.budgetid, this.budget).then(
          () => {
            this.showSuccess = true
            this.sending = false
          },
          error => {
            this.showError = true
            this.latestError = error
            this.sending = false
          }
        )
      } else {
        CondominiumService.createBudget(this.condoid, this.budget).then(
          (budget) => {
            this.$router.push('/condominium/' + this.condoid + '/expenses')
          },
          error => {
            this.showError = true
            this.latestError = error
            this.sending = false
          }
        )
      }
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
          this.showError = true
          this.latestError = error
          this.sending = false
        }
      )
    }
  }
}
</script>

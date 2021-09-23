<template>
  <v-flex xs12>
    <validation-observer v-slot="{ handleSubmit }">
      <form @submit.prevent="handleSubmit(onSubmit)">
        <v-card>
          <v-card-title>{{ $t('expense.title') }}</v-card-title>
          <v-card-text>
            <validation-provider :name="$t('expense.category.title')" rules="required" v-slot="{ errors }">
              <v-select v-model="expense.category" :label="$t('expense.category.title')" required clearable
                :items="categories" item-text="label" item-value="_id" :error-messages="errors"></v-select>
            </validation-provider>
            <validation-provider :name="$t('expense.label')" rules="required" v-slot="{ errors }">
              <v-text-field v-model="expense.label" :disabled="sending" :label="$t('expense.label')"
              required :error-messages="errors"></v-text-field>
            </validation-provider>
            <validation-provider :name="$t('expense.value')" rules="required" v-slot="{ errors }">
              <v-text-field v-model="expense.amount" :disabled="sending" :label="$t('expense.value')"
              required :prefix="locale.unit_money_acronym" :error-messages="errors"></v-text-field>
            </validation-provider>
            <validation-provider :name="$t('budget.title')" v-slot="{ errors }">
              <v-select v-model="expense.budget" :label="$t('budget.title')" clearable
                :items="budgets" item-text="label" item-value="_id" :error-messages="errors"></v-select>
            </validation-provider>
            <validation-provider :name="$t('expense.fromdate')" rules="required" v-slot="{ errors }">
              <v-menu v-model="showMenuFromDate" :close-on-content-click="false" :nudge-right="40"
                transition="scale-transition" offset-y min-width="auto">
                <template v-slot:activator="{ on, attrs }">
                  <v-text-field v-model="expense.fromdate" :disabled="sending" :label="$t('expense.fromdate')"
                    :error-messages="errors" required prepend-icon="mdi-calendar"
                    readonly v-bind="attrs" v-on="on"></v-text-field>
                </template>
                <v-date-picker v-model="expense.fromdate" @input="showMenuFromDate = false"></v-date-picker>
              </v-menu>
            </validation-provider>
            <validation-provider :name="$t('expense.todate')" v-slot="{ errors }">
              <v-menu v-model="showMenuToDate" :close-on-content-click="false" :nudge-right="40"
                transition="scale-transition" offset-y min-width="auto">
                <template v-slot:activator="{ on, attrs }">
                  <v-text-field v-model="expense.todate" :disabled="sending" :label="$t('expense.todate')"
                    :error-messages="errors" prepend-icon="mdi-calendar"
                    readonly v-bind="attrs" v-on="on"></v-text-field>
                </template>
                <v-date-picker v-model="expense.todate" @input="showMenuToDate = false"></v-date-picker>
              </v-menu>
            </validation-provider>
            <v-expansion-panels multiple v-model="panel">
              <v-expansion-panel key="0">
                <v-expansion-panel-header>{{ $t('expense.frequency.title') }}</v-expansion-panel-header>
                <v-expansion-panel-content>
                  <validation-provider :name="$t('expense.frequency.type')" rules="required" v-slot="{ errors }">
                    <v-radio-group v-model="expense.frequency.type" :error-messages="errors" @change="changeFrequency" row>
                      <template v-slot:label>
                        <label>{{ $t('expense.frequency.type') }}</label>
                      </template>
                      <v-radio :label="$t('expense.frequency.type_once')" value="once"></v-radio>
                      <v-radio :label="$t('expense.frequency.type_daily')" value="daily"></v-radio>
                      <v-radio :label="$t('expense.frequency.type_weekly')" value="weekly"></v-radio>
                      <v-radio :label="$t('expense.frequency.type_monthly')" value="monthly"></v-radio>
                      <v-radio :label="$t('expense.frequency.type_yearly')" value="yearly"></v-radio>
                    </v-radio-group>
                  </validation-provider>
                  <validation-provider :name="$t('expense.frequency.factor')" v-if="frequencyUnit" v-slot="{ errors }">
                    <v-text-field type="number" v-model="expense.frequency.factor" :disabled="sending" :label="$t('expense.frequency.factor')"
                    min="1" :suffix="frequencyUnit" :error-messages="errors"></v-text-field>
                  </validation-provider>
                </v-expansion-panel-content>
              </v-expansion-panel>
              <v-expansion-panel key="1">
                <v-expansion-panel-header>{{ $t('expense.division.title') }}</v-expansion-panel-header>
                <v-expansion-panel-content>
                  <validation-provider :name="$t('expense.division.type')" rules="required" v-slot="{ errors }">
                    <v-select v-model="expense.division.type" :label="$t('expense.division.type')" required
                      :items="divisionTypes" item-text="label" item-value="value" :error-messages="errors"></v-select>
                  </validation-provider>
                  <validation-provider :name="$t('expense.division.estates')" v-slot="{ errors }">
                    <v-select v-model="expense.division.estates" :label="$t('expense.division.estates')" multiple chips clearable
                      :items="estates" item-text="num" item-value="_id" :error-messages="errors"></v-select>
                  </validation-provider>
                </v-expansion-panel-content>
              </v-expansion-panel>
              <v-expansion-panel key="2" v-if="expenseid">
                <v-expansion-panel-header>{{ $t('expense.entries') }}</v-expansion-panel-header>
                <v-expansion-panel-content>
                </v-expansion-panel-content>
              </v-expansion-panel>
              <v-expansion-panel key="3">
                <v-expansion-panel-header>{{ $t('expense.note') }}</v-expansion-panel-header>
                <v-expansion-panel-content>
                  <validation-provider :name="$t('expense.note')" rules="" v-slot="{ errors }">
                    <v-textarea v-model="expense.note" :disabled="sending" :label="$t('expense.note')"
                    :error-messages="errors"></v-textarea>
                  </validation-provider>
                </v-expansion-panel-content>
              </v-expansion-panel>
            </v-expansion-panels>
          </v-card-text>

          <v-card-actions>
            <v-btn type="submit" :disabled="sending" color="primary" v-if="!expenseid" text>{{ $t('form.create') }}</v-btn>
            <v-btn type="submit" :disabled="sending" color="primary" v-if="expenseid" text>{{ $t('form.update.button') }}</v-btn>
          </v-card-actions>
        </v-card>

        <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
        <v-snackbar v-model="showError">{{ $t('error.form.update') }}<br />{{ latestError }}</v-snackbar>
      </form>
    </validation-observer>
    <GenericDeleteButton @delete="onDelete" v-if="expenseid" />
  </v-flex>
</template>

<script>
import GenericDeleteButton from './GenericDeleteButton.vue'
import ExpenseService from '@/services/ExpenseService'
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'Expense',
  props: ['condoid', 'expenseid'],
  components: {
    GenericDeleteButton
  },
  data: () => ({
    showMenuFromDate: false,
    showMenuToDate: false,
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false,
    locale: {},
    expense: {
      amount: 0,
      frequency: {
        type: 'once',
        factor: 1
      },
      division: {
        type: 'fraction'
      }
    },
    categories: [],
    budgets: [],
    divisionTypes: [],
    estates: [],
    panel: [0, 1],
    frequencyUnit: undefined
  }),
  mounted: function () {
    CondominiumService.getLocale(this.$route.params.condoid).then((locale) => {
      this.locale = locale
      ExpenseService.getCategories(this.locale.region).then(
        (categories) => {
          this.categories = categories
        },
        error => {
          this.showError = true
          this.latestError = error
        }
      )

      CondominiumService.getBudgets(this.condoid).then(
        (budgets) => {
          this.budgets = budgets.filter(budget => budget.type === 'regular' || budget.history.length < 1)
        },
        error => {
          this.showError = true
          this.latestError = error
        }
      )

      CondominiumService.getEstates(this.condoid, undefined, true).then(
        (estates) => {
          this.estates = estates
        },
        error => {
          this.showError = true
          this.latestError = error
        }
      )

      this.divisionTypes = [
        { label: this.$t('expense.division.type_fraction'), value: 'fraction' },
        { label: this.$t('expense.division.type_equal'), value: 'equal' },
        { label: this.$t('expense.division.type_resident'), value: 'resident' }
      ]

      if (this.expenseid) {
        CondominiumService.getExpense(this.condoid, this.expenseid).then(
          (expense) => {
            this.expense = expense
          },
          error => {
            this.showError = true
            this.latestError = error
          }
        )
      }
    })
  },
  methods: {
    onSubmit () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      if (this.expenseid) {
        CondominiumService.updateExpense(this.condoid, this.expenseid, this.expense).then(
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
        CondominiumService.createExpense(this.condoid, this.expense).then(
          (number) => {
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

      CondominiumService.deleteExpense(this.condoid, this.expense._id).then(
        () => {
          this.$router.push('/condominium/' + this.condoid + '/expenses')
        },
        error => {
          this.showError = true
          this.latestError = error
          this.sending = false
        }
      )
    },
    changeFrequency () {
      if (this.expense.frequency.type !== 'once') {
        this.frequencyUnit = this.$t('expense.frequency.type_' + this.expense.frequency.type + '_unit')
      } else {
        this.frequencyUnit = undefined
      }
    }
  }
}
</script>

<template>
  <v-flex xs12>
    <validation-observer v-slot="{ handleSubmit }">
      <form @submit.prevent="handleSubmit(onSubmit)">
        <v-card>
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
                :error-messages="errors" required></v-text-field>
            </validation-provider>
          </v-card-text>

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
import GenericDeleteButton from './GenericDeleteButton.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'Budget',
  components: {
    GenericDeleteButton
  },
  props: ['condoid', 'budgetid'],
  data: () => ({
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false,
    budget: {
      type: 'exceptional'
    },
    budgetTypes: []
  }),
  mounted: function () {
    this.budgetTypes = [
      { label: this.$t('budget.type_regular'), value: 'regular' },
      { label: this.$t('budget.type_exceptional'), value: 'exceptional' }
    ]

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

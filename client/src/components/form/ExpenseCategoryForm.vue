<template>
  <div>
    <validation-observer v-slot="{ handleSubmit }">
      <form @submit.prevent="handleSubmit(onSubmit)">
        <v-card>
          <v-card-title>{{ $t('expense.category.title') }}</v-card-title>

          <v-card-text>
            <validation-provider :name="$t('expense.category.code')" rules="required" v-slot="{ errors }">
              <v-text-field v-model="category.code" :disabled="sending" :label="$t('expense.category.code')"
              :error-messages="errors" required></v-text-field>
            </validation-provider>
            <validation-provider :name="$t('expense.category.label')" rules="required" v-slot="{ errors }">
              <v-text-field v-model="category.label" :disabled="sending" :label="$t('expense.category.label')"
              :error-messages="errors" required></v-text-field>
            </validation-provider>
            <validation-provider :name="$t('expense.category.debit')" rules="required" v-slot="{ errors }">
              <v-select v-model="category.accountnumber.debit" :label="$t('expense.category.debit')" required
                :items="numbers" item-text="label" item-value="_id"  :disabled="sending" :error-messages="errors"></v-select>
            </validation-provider>
            <validation-provider :name="$t('expense.category.credit')" rules="required" v-slot="{ errors }">
              <v-select v-model="category.accountnumber.credit" :label="$t('expense.category.credit')" required
                :items="numbers" item-text="label" item-value="_id"  :disabled="sending" :error-messages="errors"></v-select>
            </validation-provider>
          </v-card-text>

          <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

          <v-card-actions>
            <v-btn type="submit" :disabled="sending" color="primary" v-if="!category._id" text>{{ $t('form.create') }}</v-btn>
            <v-btn type="submit" :disabled="sending" color="primary" v-if="category._id" text>{{ $t('form.update.button') }}</v-btn>
          </v-card-actions>
        </v-card>

        <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
        <v-snackbar v-model="showError">{{ $t('error.form.update') }}<br />{{ latestError }}</v-snackbar>
      </form>
    </validation-observer>
    <div v-if="category._id">
      <GenericDeleteButton @delete="onDelete" />
    </div>
  </div>
</template>
<script>
import GenericDeleteButton from './GenericDeleteButton.vue'
import ExpenseService from '@/services/ExpenseService'
import AccountingService from '@/services/AccountingService'

export default {
  props: ['category'],
  components: {
    GenericDeleteButton
  },
  data: () => ({
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false,
    numbers: []
  }),
  mounted: function () {
    this.refreshAccountNumbers()
  },
  watch: {
    'category.region': function () {
      this.refreshAccountNumbers()
    }
  },
  methods: {
    refreshAccountNumbers () {
      AccountingService.getAccountingNumbers(null, this.category.region).then(
        (numbers) => {
          this.numbers = numbers
        },
        error => {
          this.showError = true
          this.latestError = error
        }
      )
    },
    onSubmit () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      if (this.category._id) {
        ExpenseService.updateCategory(this.category._id, this.category).then(
          () => {
            this.$emit('updated', this.category)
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
        ExpenseService.createCategory(this.category).then(
          (category) => {
            this.$emit('created', category)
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

      ExpenseService.deleteCategory(this.category._id).then(
        () => {
          this.$emit('deleted', this.category._id)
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

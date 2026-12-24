<template>
  <div>
    <v-form @submit.prevent="$validated($event, onSubmit)">
      <v-card>
        <v-card-title>{{ $t('expense.category.title') }}</v-card-title>

        <v-card-text>
          <v-text-field v-model="category.code" :disabled="sending" :label="$t('expense.category.code')"
          :rules="$rules('required', $t('expense.category.code'))" required></v-text-field>
          <v-text-field v-model="category.label" :disabled="sending" :label="$t('expense.category.label')"
          :rules="$rules('required', $t('expense.category.label'))" required></v-text-field>
          <v-select v-model="category.accountnumber.debit" :label="$t('expense.category.debit')" required
            :items="numbers" item-title="label" item-value="_id"  :disabled="sending" :rules="$rules('required', $t('expense.category.debit'))"></v-select>
          <v-select v-model="category.accountnumber.credit" :label="$t('expense.category.credit')" required
            :items="numbers" item-title="label" item-value="_id"  :disabled="sending" :rules="$rules('required', $t('expense.category.credit'))"></v-select>
        </v-card-text>

        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

        <v-card-actions>
          <v-btn type="submit" :disabled="sending" color="primary" v-if="!category._id" variant="text">{{ $t('form.create') }}</v-btn>
          <v-btn type="submit" :disabled="sending" color="primary" v-if="category._id" variant="text">{{ $t('form.update.button') }}</v-btn>
        </v-card-actions>
      </v-card>

      <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
    </v-form>
    <div v-if="category._id">
      <GenericDeleteButton @delete="onDelete" />
    </div>
  </div>
</template>
<script>
import GenericDeleteButton from './GenericDeleteButton.vue'
import ExpenseService from '@/services/ExpenseService'
import AccountingService from '@/services/AccountingService'
import UIService from '@/services/UIService'

export default {
  props: ['category'],
  emits: ['created', 'deleted', 'updated'],
  components: {
    GenericDeleteButton
  },
  data: () => ({
    showSuccess: false,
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
        UIService.showRestError
      )
    },
    onSubmit () {
      this.showSuccess = false
      this.sending = true

      if (this.category._id) {
        ExpenseService.updateCategory(this.category._id, this.category).then(
          () => {
            this.$emit('updated', this.category)
            this.showSuccess = true
            this.sending = false
          },
          error => {
            UIService.showRestError(error, this.$t('error.form.update'))
            this.sending = false
          }
        )
      } else {
        ExpenseService.createCategory(this.category).then(
          (category) => {
            this.$emit('created', category)
          },
          error => {
            UIService.showRestError(error)
            this.sending = false
          }
        )
      }
    },
    onDelete () {
      this.showSuccess = false
      this.sending = true

      ExpenseService.deleteCategory(this.category._id).then(
        () => {
          this.$emit('deleted', this.category._id)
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

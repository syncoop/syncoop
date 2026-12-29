<template>
  <div class="w-100">
    <v-form @submit.prevent="submitForm">
      <v-card>
        <v-card-title>{{ $t('expense.title') }}</v-card-title>
        <v-card-text>
          <InvoiceFile v-if="condoStore.canAudit" ref="invoice" v-model="expense.document" :condoid="condoid" :disabled="sending" :readonly="!condoStore.hasWritePermission" @read="onRead" />
          <v-select v-model="expense.category" :label="$t('expense.category.title')" required clearable
            :items="categories" item-title="label" item-value="_id" :rules="$rules('required', $t('expense.category.title'))"></v-select>
          <v-text-field v-model="expense.label" :disabled="sending" :label="$t('expense.label')"
          required :rules="$rules('required', $t('expense.label'))"></v-text-field>
          <v-text-field v-model="expense.amount" :disabled="sending" :label="$t('expense.value')"
          required :prefix="locale.unit_money_acronym" :rules="$rules('required', $t('expense.value'))"></v-text-field>
          <v-select v-model="expense.budget" :label="$t('budget.title')" clearable
            :items="budgets" item-title="label" item-value="_id"></v-select>
          <DateField v-model="expense.fromdate" :disabled="sending" :label="$t('expense.fromdate')" :rules="$rules('required', $t('expense.fromdate'))"></DateField>
          <DuplicateWarning v-if="!expenseid && condoStore.hasWritePermission" :condoid="condoid" :values="{ ...expense.invoice, date: expense.fromdate, total: Number(expense.amount) }" />
          <DateField v-model="expense.todate" :disabled="sending" :label="$t('expense.todate')"></DateField>
          <v-expansion-panels multiple v-model="panel">
            <v-expansion-panel key="0">
              <v-expansion-panel-title>{{ $t('expense.frequency.title') }}</v-expansion-panel-title>
              <v-expansion-panel-text>
                <v-radio-group v-model="expense.frequency.type" :rules="$rules('required', $t('expense.frequency.type'))" @update:model-value="changeFrequency" inline>
                  <template v-slot:label>
                    <label>{{ $t('expense.frequency.type') }}</label>
                  </template>
                  <v-radio :label="$t('expense.frequency.type_once')" value="once"></v-radio>
                  <v-radio :label="$t('expense.frequency.type_daily')" value="daily"></v-radio>
                  <v-radio :label="$t('expense.frequency.type_weekly')" value="weekly"></v-radio>
                  <v-radio :label="$t('expense.frequency.type_monthly')" value="monthly"></v-radio>
                  <v-radio :label="$t('expense.frequency.type_yearly')" value="yearly"></v-radio>
                </v-radio-group>
                <v-text-field v-if="frequencyUnit" type="number" v-model="expense.frequency.factor" :disabled="sending" :label="$t('expense.frequency.factor')"
                min="1" :suffix="frequencyUnit"></v-text-field>
              </v-expansion-panel-text>
            </v-expansion-panel>
            <v-expansion-panel key="1" v-if="!expense.budget">
              <v-expansion-panel-title>{{ $t('expense.division.title') }}</v-expansion-panel-title>
              <v-expansion-panel-text>
                <Division :condoid="condoid" :division="expense.division" />
              </v-expansion-panel-text>
            </v-expansion-panel>
            <v-expansion-panel key="2" v-if="expenseid">
              <v-expansion-panel-title>{{ $t('expense.entries') }}</v-expansion-panel-title>
              <v-expansion-panel-text>
              </v-expansion-panel-text>
            </v-expansion-panel>
            <v-expansion-panel key="3">
              <v-expansion-panel-title>{{ $t('expense.note') }}</v-expansion-panel-title>
              <v-expansion-panel-text>
                <v-textarea v-model="expense.note" :disabled="sending" :label="$t('expense.note')"></v-textarea>
              </v-expansion-panel-text>
            </v-expansion-panel>
          </v-expansion-panels>
          <template v-if="canSubmit">
            <v-select v-if="reviewers.length" v-model="assigned" class="mt-4" :label="$t('expense.assigned')" :items="reviewers"
              :item-title="r => r.name || $t('expense.council')" clearable :disabled="sending" hide-details />
            <p v-else class="mt-3">{{ $t('expense.noReviewer') }}</p>
            <v-alert v-if="assigned === 'council'" class="mt-3" type="info" variant="tonal">{{ $t('expense.shareReview') }}</v-alert>
          </template>
        </v-card-text>

        <v-card-actions class="flex-wrap">
          <v-btn type="submit" :disabled="sending" color="primary" v-if="!expenseid && !assigned" variant="text">{{ $t('form.create') }}</v-btn>
          <v-btn v-if="canSubmit && assigned" type="submit" value="review" :disabled="sending" variant="tonal">{{ $t('expense.submit') }}</v-btn>
          <v-btn type="submit" :disabled="sending" color="primary" v-if="expenseid" variant="text">{{ $t('form.update.button') }}</v-btn>
        </v-card-actions>
      </v-card>

      <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
    </v-form>
    <GenericDeleteButton @delete="onDelete" v-if="expenseid" />
    <EstateSharesDialog ref="shares" :condoid="condoid" @saved="onSubmit" />
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import DuplicateWarning from '@/components/DuplicateWarning.vue'
import Division from './Division.vue'
import EstateSharesDialog from './EstateSharesDialog.vue'
import InvoiceFile from './InvoiceFile.vue'
import GenericDeleteButton from './GenericDeleteButton.vue'
import BankService from '@/services/BankService'
import ExpenseService from '@/services/ExpenseService'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import { getInvoiceLabel, getInvoiceSource } from '@/utils/invoice'

export default {
  name: 'Expense',
  props: ['condoid', 'expenseid'],
  components: {
    Division,
    DuplicateWarning,
    EstateSharesDialog,
    GenericDeleteButton,
    InvoiceFile
  },
  data: () => ({
    assigned: null,
    reviewers: [],
    showSuccess: false,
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
    panel: [0, 1],
    frequencyUnit: undefined
  }),
  computed: {
    ...mapStores(useCondoStore),
    canSubmit () {
      return !this.expenseid && this.expense.frequency.type === 'once' && this.condoStore.hasWritePermission && this.condoStore.properties.invoiceReviews
    }
  },
  mounted: function () {
    if (this.canSubmit) BankService.call(this.condoid, 'get', '/expense-reviews/reviewers').then(rows => { this.reviewers = rows }, UIService.showRestError)
    this.locale = this.condoStore.locale
    ExpenseService.getCategories(this.locale.region).then(
      (categories) => {
        this.categories = categories
      },
      UIService.showRestError
    )

    CondominiumService.getBudgets(this.condoid).then(
      (budgets) => {
        this.budgets = budgets.filter(budget => budget._id === this.expense.budget || (budget.type !== 'worksfund' && !budget.finished))
      },
      UIService.showRestError
    )

    if (this.expenseid) {
      CondominiumService.getExpense(this.condoid, this.expenseid).then(
        (expense) => {
          this.expense = expense
          this.changeFrequency()
        },
        UIService.showRestError
      )
    }
  },
  methods: {
    /** Only a proposal: nothing is saved before the form is. */
    onRead ({ fields, category }) {
      const { credit, total, date } = fields
      this.expense.invoice = getInvoiceSource(fields)
      this.expense.label = getInvoiceLabel(fields) || this.expense.label
      if (date) {
        this.expense.fromdate = date.slice(0, 10)
      }
      if (total && !credit) {
        this.expense.amount = total
      }
      if (this.categories.some(({ _id }) => _id === category)) {
        this.expense.category = category
      }
    },
    submitForm (event) {
      const review = !!(this.canSubmit && this.assigned)
      this.$validated(event, () => this.onSubmit(review))
    },
    async onSubmit (review = false) {
      this.showSuccess = false
      this.sending = true
      try {
        this.expense.document = await this.$refs.invoice?.save(this.expense.label)
      } catch (error) {
        return this.onSubmitError(error)
      }

      if (this.expenseid) {
        CondominiumService.updateExpense(this.condoid, this.expenseid, this.expense).then(
          () => {
            this.showSuccess = true
            this.sending = false
          },
          error => this.onSubmitError(error, this.$t('error.form.update'))
        )
      } else {
        const request = review === true
          ? BankService.call(this.condoid, 'post', '/expense-reviews', { ...this.expense, assigned: this.assigned })
          : CondominiumService.createExpense(this.condoid, this.expense)
        request.then(
          (number) => {
            this.$router.push('/condominium/' + this.condoid + '/expenses' + (review === true ? '?tab=reviews' : ''))
          },
          error => this.onSubmitError(error)
        )
      }
    },
    onSubmitError (error, title = undefined) {
      this.sending = false
      if (UIService.isMissingShares(error)) {
        // The expense is submitted again once the shares are saved
        this.$refs.shares.open(error.data)
      } else {
        UIService.showRestError(error, title)
      }
    },
    onDelete () {
      this.showSuccess = false
      this.sending = true

      CondominiumService.deleteExpense(this.condoid, this.expense._id).then(
        () => {
          this.$router.push('/condominium/' + this.condoid + '/expenses')
        },
        error => {
          UIService.showRestError(error)
          this.sending = false
        }
      )
    },
    changeFrequency () {
      this.assigned = null
      if (this.expense.frequency.type !== 'once') {
        this.frequencyUnit = this.$t('expense.frequency.type_' + this.expense.frequency.type + '_unit')
      } else {
        this.frequencyUnit = undefined
      }
    }
  }
}
</script>

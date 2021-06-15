<template>
  <v-card>
    <v-card-title>
      <v-menu v-model="showMenuFromDate" :close-on-content-click="false" :nudge-right="40"
        transition="scale-transition" offset-y min-width="auto">
        <template v-slot:activator="{ on, attrs }">
          <v-text-field v-model="fromdate" :label="$t('expense.fromdate')"
            prepend-icon="mdi-calendar" v-bind="attrs" v-on="on"></v-text-field>
        </template>
        <v-date-picker v-model="fromdate" @input="refreshExpenses"></v-date-picker>
      </v-menu>
    </v-card-title>
    <v-card-text class="py-0">
      <div class="text-center pt-2">
        <v-btn color="primary" class="text--primary" @click="$router.push('/condominium/' + $route.params.condoid + '/expense/create')">
          {{ $t('expense.create') }}
        </v-btn>
      </div>
      <v-data-table :headers="headers" :items="expenses" sort-by="nextdate">
        <template v-slot:item.date="{ item }">
          <label>{{ new Date(item.date).toLocaleDateString() }}</label>
        </template>
        <template v-slot:item.amount="{ item }">
          <MoneyValue :value="item.amount" colored nomark=true />
        </template>
        <template v-slot:item.v-category="{ item }">
          <label>{{ getCategoryLabel(item.category) }}</label>
        </template>
        <template v-slot:item.actions="{ item }">
          <v-btn color="primary" @click="$router.push('/condominium/' + item.condo + '/expense/' + item._id)" icon>
            <v-icon class="mr-2">mdi-book-open</v-icon>
          </v-btn>
        </template>
      </v-data-table>
    </v-card-text>
  </v-card>
</template>
<script>
import MoneyValue from '@/components/MoneyValue.vue'
import ExpenseService from '@/services/ExpenseService'
import CondominiumService from '@/services/CondominiumService'

export default {
  components: {
    MoneyValue
  },
  data: () => ({
    showError: false,
    showMenuFromDate: false,
    latestError: null,
    fromdate: undefined,
    headers: [],
    expenses: [],
    categories: []
  }),
  mounted: function () {
    this.headers = [{
      text: this.$t('expense.nextdate'),
      value: 'nextdate',
      sortable: true
    }, {
      text: this.$t('expense.label'),
      value: 'label',
      sortable: true
    }, {
      text: this.$t('expense.category.title'),
      value: 'v-category',
      sortable: true
    }, {
      text: this.$t('expense.value'),
      value: 'amount',
      sortable: true
    }, {
      text: this.$t('form.actions'),
      value: 'actions',
      sortable: false
    }]

    this.getCategories()
    this.refreshExpenses()
  },
  methods: {
    getCategories () {
      CondominiumService.getLocale(this.$route.params.condoid).then((locale) => {
        ExpenseService.getCategories(locale.region).then(
          (categories) => {
            this.categories = categories
          },
          error => {
            this.showError = true
            this.latestError = error
          }
        )
      })
    },
    getCategoryLabel (categoryid) {
      const category = this.categories.find(cat => cat._id === categoryid)
      if (category) {
        return category.label
      }
      return this.$t('form.unknown')
    },
    refreshExpenses () {
      this.showMenuFromDate = false

      CondominiumService.getExpenses(this.$route.params.condoid, this.fromdate).then(
        (expenses) => {
          this.expenses = expenses
        },
        error => {
          this.showError = true
          this.latestError = error
        }
      )
    }
  }
}
</script>

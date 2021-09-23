<template>
  <v-card>
    <v-card-text class="py-0">
      <div class="text-center pt-2">
        <v-btn color="primary" class="text--primary" @click="$router.push('/condominium/' + $route.params.condoid + '/fundraising/create')">
          {{ $t('fundraising.create') }}
        </v-btn>
      </div>
      <v-data-table :headers="headers" :items="fundraisings" sort-by="lastupdate">
        <template v-slot:item.v-budget="{ item }">
          <label>{{ getBudgetTitle(item.budget) }}</label>
        </template>
        <template v-slot:item.v-state="{ item }">
          <label>{{ $t('fundraising.state_' + item.state) }}</label>
        </template>
        <template v-slot:item.actions="{ item }">
          <v-btn color="primary" @click="$router.push('/condominium/' + item.condo + '/fundraising/' + item._id)" icon>
            <v-icon class="mr-2">mdi-book-open</v-icon>
          </v-btn>
        </template>
      </v-data-table>
    </v-card-text>
  </v-card>
</template>
<script>
import CondominiumService from '@/services/CondominiumService'

export default {
  props: ['condoid'],
  data: () => ({
    showError: false,
    latestError: null,
    headers: [],
    fundraisings: [],
    budgets: [],
    locale: {}
  }),
  mounted: function () {
    this.headers = [{
      text: this.$t('fundraising.label'),
      value: 'label',
      sortable: true
    }, {
      text: this.$t('fundraising.budget'),
      value: 'v-budget',
      sortable: true
    }, {
      text: this.$t('fundraising.state'),
      value: 'v-state',
      sortable: true
    }, {
      text: this.$t('form.actions'),
      value: 'actions',
      sortable: false
    }]

    this.getBudgets()
    this.refreshFundraisings()
  },
  methods: {
    getBudgets () {
      CondominiumService.getLocale(this.condoid).then((locale) => {
        this.locale = locale
        CondominiumService.getBudgets(this.condoid).then(
          (budgets) => {
            this.budgets = budgets
          },
          error => {
            this.showError = true
            this.latestError = error
          }
        )
      })
    },
    getBudgetTitle (budgetid) {
      const budget = this.budgets.find(b => b._id === budgetid)
      if (budget) {
        return budget.label + ' (' + budget.amount + ' ' + this.locale.unit_money_acronym + ')'
      }
      return this.$t('form.unknown')
    },
    refreshFundraisings () {
      CondominiumService.getFundraisings(this.condoid).then(
        (fundraisings) => {
          this.fundraisings = fundraisings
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

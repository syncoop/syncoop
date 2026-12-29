<template>
  <v-card>
    <v-card-text class="py-0">
      <div class="d-flex flex-wrap justify-end ga-2 pa-3" v-if="!readOnly">
        <v-btn color="primary" @click="$router.push('/condominium/' + $route.params.condoid + '/fundraising/create')">
          {{ $t('fundraising.create') }}
        </v-btn>
      </div>
      <v-data-table :headers="headers" :items="fundraisings" :sort-by="[{ key: 'lastupdate' }]">
        <template v-slot:item.v-budget="{ item }">
          <label v-for="(budget, index) in item.budgets" :key="budget"><span v-if="index > 0">, </span>{{ getBudgetTitle(budget) }}</label>
        </template>
        <template v-slot:item.v-state="{ item }">
          <label>{{ $t('fundraising.state_' + item.state) }}</label>
        </template>
        <template v-slot:item.actions="{ item }">
          <v-btn v-if="condoStore.canAudit" variant="text" color="primary" :to="{ path: '/condominium/' + condoid + '/worksfund', query: { call: item._id } }">{{ $t('reserve.track') }}</v-btn>
          <v-btn v-if="!readOnly" color="primary" @click="$router.push('/condominium/' + item.condo + '/fundraising/' + item._id)" icon variant="text">
            <v-icon class="mr-2">mdi-book-open</v-icon>
          </v-btn>
        </template>
      </v-data-table>
    </v-card-text>
  </v-card>
</template>
<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import { formatAmount } from '@/plugins/format'

export default {
  props: ['condoid', 'readOnly'],
  data: () => ({
    headers: [],
    fundraisings: [],
    budgets: [],
    locale: {}
  }),
  computed: {
    ...mapStores(useCondoStore)
  },
  mounted: function () {
    this.headers = [{
      title: this.$t('fundraising.label'),
      key: 'label',
      sortable: true
    }, {
      title: this.$t('fundraising.budget'),
      key: 'v-budget',
      sortable: true
    }, {
      title: this.$t('fundraising.state'),
      key: 'v-state',
      sortable: true
    }, {
      title: this.$t('form.actions'),
      key: 'actions',
      sortable: false
    }]

    this.getBudgets()
    this.refreshFundraisings()
  },
  methods: {
    getBudgets () {
      this.locale = this.condoStore.locale
      CondominiumService.getBudgets(this.condoid).then(
        (budgets) => {
          this.budgets = budgets
        },
        UIService.showRestError
      )
    },
    getBudgetTitle (budgetid) {
      const budget = this.budgets.find(b => b._id === budgetid)
      if (budget) {
        return budget.label + ' (' + formatAmount(budget.amount) + ' ' + this.locale.unit_money_acronym + ')'
      }
      return this.$t('form.unknown')
    },
    refreshFundraisings () {
      CondominiumService.getFundraisings(this.condoid).then(
        (fundraisings) => {
          this.fundraisings = fundraisings
        },
        UIService.showRestError
      )
    }
  }
}
</script>

<template>
  <v-card>
    <v-card-text class="py-0">
      <div class="text-center pt-2">
        <v-btn color="primary" class="text--primary" @click="$router.push('/condominium/' + $route.params.condoid + '/budget/create')">
          {{ $t('budget.create') }}
        </v-btn>
      </div>
      <v-data-table :headers="headers" :items="budgets" sort-by="lastupdate">
        <template v-slot:item.v-amount="{ item }">
          <MoneyValue :value="item.amount" nomark=true />
        </template>
        <template v-slot:item.v-category="{ item }">
          <label>{{ getCategoryLabel(item.category) }}</label>
        </template>
        <template v-slot:item.actions="{ item }">
          <v-btn color="primary" @click="$router.push('/condominium/' + item.condo + '/budget/' + item._id)" icon>
            <v-icon class="mr-2">mdi-book-open</v-icon>
          </v-btn>
        </template>
      </v-data-table>
    </v-card-text>
  </v-card>
</template>
<script>
import MoneyValue from '@/components/MoneyValue.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  components: {
    MoneyValue
  },
  props: ['condoid'],
  data: () => ({
    showError: false,
    latestError: null,
    headers: [],
    budgets: []
  }),
  mounted: function () {
    this.headers = [{
      text: this.$t('budget.label'),
      value: 'label',
      sortable: true
    }, {
      text: this.$t('budget.type'),
      value: 'v-type',
      sortable: true
    }, {
      text: this.$t('budget.amount'),
      value: 'v-amount',
      sortable: true
    }, {
      text: this.$t('form.actions'),
      value: 'actions',
      sortable: false
    }]

    this.refreshBudgets()
  },
  methods: {
    refreshBudgets () {
      CondominiumService.getBudgets(this.condoid).then(
        (budgets) => {
          this.budgets = budgets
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

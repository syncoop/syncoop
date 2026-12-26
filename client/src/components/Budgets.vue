<template>
  <v-card>
    <v-card-text class="py-0">
      <div class="d-flex flex-wrap justify-end ga-2 pa-3" v-if="!readOnly">
        <v-btn color="primary" @click="$router.push('/condominium/' + $route.params.condoid + '/budget/create')">
          {{ $t('budget.create') }}
        </v-btn>
      </div>
      <v-data-table :headers="headers" :items="budgets" :sort-by="[{ key: 'lastupdate' }]">
        <template v-slot:item.v-amount="{ item }">
          <MoneyValue :value="item.amount" nomark />
        </template>
        <template v-slot:item.v-type="{ item }">
          <label>{{ $t('budget.type_' + item.type) }}</label>
        </template>
        <template v-slot:item.actions="{ item }" v-if="!readOnly">
          <v-btn color="primary" @click="$router.push('/condominium/' + item.condo + '/budget/' + item._id)" icon variant="text">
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
import UIService from '@/services/UIService'

export default {
  components: {
    MoneyValue
  },
  props: ['condoid', 'readOnly'],
  data: () => ({
    headers: [],
    budgets: []
  }),
  mounted: function () {
    this.headers = [{
      title: this.$t('budget.label'),
      key: 'label',
      sortable: true
    }, {
      title: this.$t('budget.amount'),
      key: 'v-amount',
      sortable: true
    }, {
      title: this.$t('budget.type'),
      key: 'v-type',
      sortable: true
    }, {
      title: this.$t('form.actions'),
      key: 'actions',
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
        UIService.showRestError
      )
    }
  }
}
</script>

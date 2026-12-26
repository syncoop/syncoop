<template>
  <v-card>
    <v-card-title>
      <DateField v-model="fromdate" :label="$t('expense.fromdate')" clearable @update:model-value="refreshExpenses"></DateField>
    </v-card-title>
    <v-card-text class="py-0">
      <div class="d-flex flex-wrap justify-end ga-2 pa-3" v-if="!readOnly">
        <v-btn color="primary" @click="$router.push('/condominium/' + $route.params.condoid + '/expense/create')">
          {{ $t('expense.create') }}
        </v-btn>
      </div>
      <v-data-table :headers="headers" :items="expenses" :sort-by="[{ key: 'nextdate' }]">
        <template v-slot:item.nextdate="{ item }">
          <label v-if="item.nextdate">{{ $date(item.nextdate) }}</label>
        </template>
        <template v-slot:item.amount="{ item }">
          <MoneyValue :value="item.amount" colored nomark />
        </template>
        <template v-slot:item.v-category="{ item }">
          <label>{{ getCategoryLabel(item.category) }}</label>
        </template>
        <template v-slot:item.actions="{ item }">
          <v-btn color="primary" @click="$router.push('/condominium/' + item.condo + '/expense/' + item._id)" icon variant="text">
            <v-icon class="mr-2">mdi-book-open</v-icon>
          </v-btn>
          <v-btn v-if="item.document && condoStore.canAudit" icon="mdi-paperclip" variant="text" :title="$t('invoice.open')" @click="$router.push('/condominium/' + item.condo + '/document/' + item.document)"></v-btn>
        </template>
      </v-data-table>
    </v-card-text>
  </v-card>
</template>
<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import MoneyValue from '@/components/MoneyValue.vue'
import ExpenseService from '@/services/ExpenseService'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  components: {
    MoneyValue
  },
  props: ['condoid', 'readOnly'],
  data: () => ({
    fromdate: undefined,
    headers: [],
    expenses: [],
    categories: []
  }),
  computed: {
    ...mapStores(useCondoStore)
  },
  mounted: function () {
    this.headers = [{
      title: this.$t('expense.nextdate'),
      key: 'nextdate',
      sortable: true
    }, {
      title: this.$t('expense.label'),
      key: 'label',
      sortable: true
    }, {
      title: this.$t('expense.category.title'),
      key: 'v-category',
      sortable: true
    }, {
      title: this.$t('expense.value'),
      key: 'amount',
      sortable: true
    }, {
      title: this.$t('form.actions'),
      key: 'actions',
      sortable: false
    }]

    this.getCategories()
    this.refreshExpenses()
  },
  methods: {
    getCategories () {
      const locale = this.condoStore.locale
      ExpenseService.getCategories(locale.region).then(
        (categories) => {
          this.categories = categories
        },
        UIService.showRestError
      )
    },
    getCategoryLabel (categoryid) {
      const category = this.categories.find(cat => cat._id === categoryid)
      if (category) {
        return category.label
      }
      return this.$t('form.unknown')
    },
    refreshExpenses () {

      CondominiumService.getExpenses(this.condoid, this.fromdate).then(
        (expenses) => {
          this.expenses = expenses
        },
        UIService.showRestError
      )
    }
  }
}
</script>

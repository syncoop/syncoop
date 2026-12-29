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
      <ListFilter v-model="shown" :items="expenses" :texts="getTexts" :selects="selects" />
      <v-data-table :headers="headers" :items="shown" :items-per-page="25" :sort-by="[{ key: 'nextdate' }]">
        <template v-slot:item.fromdate="{ item }">{{ $date(item.fromdate) }}</template>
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
          <v-btn v-if="!readOnly" color="primary" @click="$router.push('/condominium/' + item.condo + '/expense/' + item._id)" icon variant="text">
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
import ListFilter from '@/components/ListFilter.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import ExpenseService from '@/services/ExpenseService'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import { getYears } from '@/utils/filter'

export default {
  name: 'Expenses',
  components: {
    ListFilter,
    MoneyValue
  },
  props: ['condoid', 'readOnly'],
  data: () => ({
    fromdate: undefined,
    headers: [],
    expenses: [],
    shown: [],
    categories: []
  }),
  computed: {
    ...mapStores(useCondoStore),
    selects () {
      const today = new Date()
      const used = new Set(this.expenses.map(({ category }) => category))
      return [
        { key: 'category', label: this.$t('expense.category.title'), items: this.categories.filter(({ _id }) => used.has(_id)).map(({ _id, label }) => ({ value: _id, label })), test: ({ category }, value) => category === value },
        {
          // A recurrent expense is in each of its years
          key: 'year', label: this.$t('form.year'), items: getYears([...this.expenses.flatMap(({ fromdate, todate }) => [fromdate, todate]), today]).map(year => ({ value: year, label: String(year) })),
          test: ({ fromdate, todate, frequency }, value) => {
            const last = frequency?.type === 'once' || !frequency ? fromdate : todate
            return new Date(fromdate).getFullYear() <= value && (!last || new Date(last).getFullYear() >= value)
          }
        }
      ]
    }
  },
  mounted: function () {
    this.headers = [{
      title: this.$t('accounting.date'),
      key: 'fromdate',
      sortable: true
    }, {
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
    getTexts ({ label, category, amount, note, invoice }) {
      return [label, this.getCategoryLabel(category), amount, note, invoice?.number, invoice?.supplier]
    },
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

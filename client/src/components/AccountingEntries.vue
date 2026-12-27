<template>
  <div>
    <div class="d-flex flex-wrap justify-end ga-2 pa-3" v-if="!readOnly">
      <v-btn color="primary" @click="$router.push('/condominium/' + condoid + '/accounting/exercise/' + exerciseid + '/entry/create')">
        {{ $t('accounting.create') }}
      </v-btn>
    </div>
    <ListFilter v-model="shown" :items="rows" :texts="getTexts" />
    <v-data-table :headers="headers" :items="shown" :items-per-page="25" item-value="_id" :sort-by="[{ key: 'date' }]" v-model:expanded="expanded" expand-strategy="single" show-expand>
      <template v-slot:item.date="{ item }">
        <label>{{ $date(item.date) }}</label>
      </template>
      <template v-slot:item.label="{ item }">
        {{ item.label }}
        <v-chip size="x-small" class="ml-1" v-if="item.state !== 'confirmed'">{{ $t('accounting.entry.state.' + item.state) }}</v-chip>
        <v-chip size="x-small" class="ml-1" color="error" v-if="item.reversedby">{{ $t('books.reversed') }}</v-chip>
        <v-chip size="x-small" class="ml-1" v-if="item.reversal">{{ $t('books.reversal') }}</v-chip>
      </template>
      <template v-slot:item.value="{ item }">
        <label><MoneyValue :value="item.value" nomark /></label>
      </template>
      <template v-slot:expanded-row="{ columns, item }">
        <tr>
          <td :colspan="columns.length">
            <v-table density="compact">
              <thead>
                <tr>
                  <th class="text-left">{{ $t('accounting.account') }}</th>
                  <th class="text-left">{{ $t('accounting.debit') }}</th>
                  <th class="text-left">{{ $t('accounting.credit') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(split, index) in item.splits" :key="index">
                  <td>{{ getAccountingNumber(split.accountnumber)?.code }} {{ getAccountingNumber(split.accountnumber)?.label }}</td>
                  <td>{{ split.debit }}</td>
                  <td>{{ split.credit }}</td>
                </tr>
              </tbody>
            </v-table>
          </td>
        </tr>
      </template>
      <template v-slot:item.actions="{ item }">
        <v-btn color="primary" @click="$router.push('/condominium/' + condoid + '/accounting/exercise/' + exerciseid + '/entry/' + item._id)" icon variant="text">
          <v-icon class="mr-2">mdi-book-open</v-icon>
        </v-btn>
      </template>
      <template v-slot:no-data>
        <label>{{ $t('form.nodata') }}</label>
      </template>
    </v-data-table>
  </div>
</template>
<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import CondominiumService from '@/services/CondominiumService'
import ListFilter from '@/components/ListFilter.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import UIService from '@/services/UIService'

export default {
  name: 'AccountingEntries',
  components: {
    ListFilter,
    MoneyValue
  },
  props: ['condoid', 'exerciseid', 'readOnly'],
  data: () => ({
    headers: [],
    entries: [],
    shown: [],
    numbers: [],
    expanded: []
  }),
  computed: {
    ...mapStores(useCondoStore),
    rows () {
      return this.entries.map(entry => ({ ...entry, value: this.getEntrySum(entry) }))
    }
  },
  mounted: function () {
    this.headers = [{
      title: '',
      key: 'data-table-expand'
    }, {
      title: this.$t('books.num'),
      key: 'num',
      sortable: true
    }, {
      title: this.$t('accounting.date'),
      key: 'date',
      sortable: true
    }, {
      title: this.$t('accounting.label'),
      key: 'label',
      sortable: true
    }, {
      title: this.$t('accounting.value'),
      key: 'value',
      sortable: true
    }, {
      title: this.$t('form.actions'),
      key: 'actions',
      sortable: false
    }]

    this.getAccountingNumbers()

    CondominiumService.getAccountingEntries(this.condoid, this.exerciseid).then(
      (entries) => {
        this.entries = entries
      },
      UIService.showRestError
    )
  },
  methods: {
    getTexts ({ num, label, value, splits }) {
      const numbers = splits.map(({ accountnumber }) => this.getAccountingNumber(accountnumber))
      return [num, label, value, ...splits.flatMap(({ debit, credit }) => [debit, credit]), ...numbers.flatMap(number => [number?.code, number?.label])]
    },
    getAccountingNumbers () {
      const locale = this.condoStore.locale
      CondominiumService.getAccountingNumbers(this.$route.params.condoid, undefined, locale.region).then(
        (numbers) => {
          this.numbers = numbers
        },
        UIService.showRestError
      )
    },
    getAccountingNumber (numberid) {
      return this.numbers.find(number => number._id === numberid)
    },
    getEntrySum (entry) {
      let totalcredit = 0
      entry.splits.forEach((split) => {
        if (split.credit) {
          totalcredit += split.credit
        }
      })
      return totalcredit
    }
  }
}
</script>

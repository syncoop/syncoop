<template>
  <div>
    <div class="text-center pt-2">
      <v-btn color="primary" class="text--primary" @click="$router.push('/condominium/' + condoid + '/accounting/exercise/' + exerciseid + '/entry/create')">
        {{ $t('accounting.create') }}
      </v-btn>
    </div>
    <v-data-table :headers="headers" :items="entries" item-key="_id" sort-by="date" :expanded.sync="expanded" single-expand show-expand>
      <template v-slot:item.date="{ item }">
        <label>{{ new Date(item.date).toLocaleDateString() }}</label>
      </template>
      <template v-slot:item.value="{ item }">
        <label><MoneyValue :value="getEntrySum(item)" nomark=true /></label>
      </template>
      <template v-slot:expanded-item="{ headers, item }">
          <td :colspan="headers.length - 1">
            <v-simple-table dense>
              <template v-slot:default>
                <thead>
                  <tr>
                    <th class="text-left">
                      {{ $t('accounting.account') }}
                    </th>
                    <th class="text-left">
                      {{ $t('accounting.debit') }}
                    </th>
                    <th class="text-left">
                      {{ $t('accounting.credit') }}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="split in item.splits" :key="split._id">
                    <td>{{ getAccountingNumber(split.accountnumber).code }} {{ getAccountingNumber(split.accountnumber).label }}</td>
                    <td>{{ split.credit }}</td>
                    <td>{{ split.debit }}</td>
                  </tr>
                </tbody>
              </template>
            </v-simple-table>
          </td>
      </template>
      <template v-slot:item.actions="{ item }">
        <v-btn color="primary" @click="$router.push('/condominium/' + condoid + '/accounting/exercise/' + exerciseid + '/entry/' + item._id)" icon>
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
import CondominiumService from '@/services/CondominiumService'
import MoneyValue from '@/components/MoneyValue.vue'

export default {
  components: {
    MoneyValue
  },
  props: ['condoid', 'exerciseid'],
  data: () => ({
    showError: false,
    latestError: null,
    headers: [],
    entries: [],
    numbers: [],
    expanded: []
  }),
  mounted: function () {
    this.headers = [{
      text: this.$t('accounting.date'),
      value: 'date',
      sortable: true
    }, {
      text: this.$t('accounting.label'),
      value: 'label',
      sortable: true
    }, {
      text: this.$t('accounting.value'),
      value: 'value',
      sortable: true
    }, {
      text: this.$t('form.actions'),
      value: 'actions',
      sortable: false
    }]

    this.getAccountingNumbers()

    CondominiumService.getAccountingEntries(this.condoid, this.exerciseid).then(
      (entries) => {
        this.entries = entries
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  },
  methods: {
    getAccountingNumbers () {
      CondominiumService.getLocale(this.$route.params.condoid).then((locale) => {
        CondominiumService.getAccountingNumbers(this.$route.params.condoid, undefined, locale.region).then(
          (numbers) => {
            this.numbers = numbers
          },
          error => {
            this.showError = true
            this.latestError = error
          }
        )
      })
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

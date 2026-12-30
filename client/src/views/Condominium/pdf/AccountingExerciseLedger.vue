<template>
  <div class="w-100" :id="loaded ? 'ledger' : undefined">
    <v-row>
      <h5 class="text-headline-small mb-5">{{ $t('accounting.ledger') }} - {{ exercise?.label }}</h5>
      <v-spacer />
      <span class="text-title-medium mb-5">{{ condo?.name }}</span>
    </v-row>
    <v-progress-linear v-if="!loaded" indeterminate color="primary"></v-progress-linear>
    <v-data-table
      v-else
      :headers="headers"
      :items="accountnumbersWithEntries"
      class="elevation-1"
      density="compact"
      hide-default-footer
      :items-per-page="-1"
      :sort-by="[{ key: 'code' }]"
    >
      <template v-slot:item="{ item }">
        <tr>
          <td :colspan="2">{{ item.code }} {{ item.label }}</td>
          <td v-if="item.account && item.account.balance.initial !== 0">{{ $t('accounting.balance.initial') }}</td>
          <td v-if="item.account && item.account.balance.initial < 0"><MoneyValue :value="item.account.balance.initial" nomark nozero nounit /></td>
          <td v-if="item.account && item.account.balance.initial > 0"><MoneyValue :value="item.account.balance.initial" nomark nozero nounit /></td>
        </tr>
        <template v-for="entry in item.account.refs.history" :key="entry._id">
          <tr v-for="(split, index) in getSplitsForAccountNumber(item._id, entry.splits)" :key="`${item._id}-${entry._id}-${index}`">
            <td>{{ entry.fec ? entry.fec.journal + ' ' + entry.fec.number : entry.num }}</td>
            <td>
              <v-tooltip location="bottom">
               <template v-slot:activator="{ props }">
                 <v-btn v-bind="props" variant="text">{{ $date(entry.date) }}</v-btn>
               </template>
               <span class="text-body-small">{{ entry._id }}</span>
              </v-tooltip>
            </td>
            <td>{{ entry.label }}</td>
            <td><MoneyValue :value="split.debit" nomark nozero nounit /></td>
            <td><MoneyValue :value="split.credit" nomark nozero nounit /></td>
          </tr>
        </template>
        <tr v-if="item.account">
          <th colspan="2"></th>
          <th class="text-start">{{ $t('accounting.total') }}</th>
          <th class="text-start"><MoneyValue :value="item.account.balance.sumdebit" nomark /></th>
          <th class="text-start"><MoneyValue :value="item.account.balance.sumcredit" nomark /></th>
        </tr>
      </template>
    </v-data-table>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import MoneyValue from '@/components/MoneyValue.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  components: {
    MoneyValue
  },
  data: () => ({
    condo: undefined,
    exercise: undefined,
    accountnumbers: [],
    loaded: false,
    headers: [],
    expanded: []
  }),
  mounted: function () {
    this.condo = this.condoStore.getCondo

    this.headers = [{
      title: this.$t('accounting.number'),
      key: 'v-num',
      sortable: false
    }, {
      title: this.$t('accounting.date'),
      key: 'v-date',
      sortable: false
    }, {
      title: this.$t('accounting.label'),
      key: 'label',
      sortable: false
    }, {
      title: this.$t('accounting.debit'),
      key: 'debit',
      sortable: false
    }, {
      title: this.$t('accounting.credit'),
      key: 'credit',
      sortable: false
    }]

    CondominiumService.getAccountingExercise(this.$route.params.condoid, this.$route.params.exerciseid).then((exercise) => {
      this.exercise = exercise
    }, UIService.showRestError)

    CondominiumService.getAccountingNumbers(this.$route.params.condoid, undefined, this.condo.region).then(async (accountnumbers) => {
      await Promise.all(accountnumbers.map(async (accountnumber) => {
        accountnumber.account = await CondominiumService.getAccountingAccountByNumber(this.$route.params.condoid, this.$route.params.exerciseid, accountnumber._id, undefined, {})
      }))
      this.accountnumbers = accountnumbers
      this.loaded = true
    }, UIService.showRestError)
  },
  methods: {
    getSplitsForAccountNumber (accountnumber, splits) {
      return splits.filter(s => s.accountnumber === accountnumber)
    }
  },
  computed: {
    ...mapStores(useCondoStore),
    accountnumbersWithEntries () {
      return this.accountnumbers.filter(accountnumber => accountnumber.account.refs.history.length > 0)
    }
  }
}
</script>

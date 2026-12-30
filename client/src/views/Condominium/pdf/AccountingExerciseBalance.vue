<template>
  <div class="w-100" :id="loaded ? 'balance' : undefined">
    <v-row>
      <h5 class="text-headline-small mb-5">{{ $t('accounting.trialbalance') }} - {{ exercise?.label }}</h5>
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
      <template v-slot:item.v-num="{ item }">
        <span>{{ item.code }} {{ item.label }}</span>
      </template>
      <template v-slot:item.v-initialbalance="{ item }">
        <span><MoneyValue :value="item.account.balance.initial" nomark /></span>
      </template>
      <template v-slot:item.v-sumdebit="{ item }">
        <span><MoneyValue :value="item.account.balance.sumdebit" nomark /></span>
      </template>
      <template v-slot:item.v-sumcredit="{ item }">
        <span><MoneyValue :value="item.account.balance.sumcredit" nomark /></span>
      </template>
      <template v-slot:item.v-balancedebit="{ item }">
        <span><MoneyValue :value="item.account.balance.forecast * -1" nomark v-if="item.account.balance.forecast < 0" /></span>
      </template>
      <template v-slot:item.v-balancecredit="{ item }">
        <span><MoneyValue :value="item.account.balance.forecast" nomark v-if="item.account.balance.forecast >= 0" /></span>
      </template>
      <template v-slot:body.append>
        <tr class="font-weight-bold">
          <th class="text-start"></th>
          <th class="text-start">{{ $t('accounting.total') }}</th>
          <th class="text-start"></th>
          <th class="text-start"><MoneyValue :value="balancesum.sumdebit" nomark /></th>
          <th class="text-start"><MoneyValue :value="balancesum.sumcredit" nomark /></th>
          <th class="text-start"><MoneyValue :value="balancesum.balancedebit * -1" nomark /></th>
          <th class="text-start"><MoneyValue :value="balancesum.balancecredit" nomark /></th>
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
    expanded: [],
    balancesum: {
      sumdebit: 0,
      sumcredit: 0,
      balancedebit: 0,
      balancecredit: 0
    }
  }),
  mounted: function () {
    this.condo = this.condoStore.getCondo

    this.headers = [{
      title: this.$t('accounting.number'),
      key: 'v-num',
      sortable: false
    }, {
      title: this.$t('accounting.label'),
      key: 'label',
      sortable: false
    }, {
      title: this.$t('accounting.balance.initial'),
      key: 'v-initialbalance',
      sortable: false
    }, {
      title: this.$t('accounting.sum') + ' ' + this.$t('accounting.debit'),
      key: 'v-sumdebit',
      sortable: false
    }, {
      title: this.$t('accounting.sum') + ' ' + this.$t('accounting.credit'),
      key: 'v-sumcredit',
      sortable: false
    }, {
      title: this.$t('accounting.balance.title') + ' ' + this.$t('accounting.debit'),
      key: 'v-balancedebit',
      sortable: false
    }, {
      title: this.$t('accounting.balance.title') + ' ' + this.$t('accounting.credit'),
      key: 'v-balancecredit',
      sortable: false
    }]

    CondominiumService.getAccountingExercise(this.$route.params.condoid, this.$route.params.exerciseid).then((exercise) => {
      this.exercise = exercise
    }, UIService.showRestError)

    CondominiumService.getAccountingNumbers(this.$route.params.condoid, undefined, this.condo.region).then(async (accountnumbers) => {
      await Promise.all(accountnumbers.map(async (accountnumber) => {
        accountnumber.account = await CondominiumService.getAccountingAccountByNumber(this.$route.params.condoid, this.$route.params.exerciseid, accountnumber._id, undefined, {})
      }))
      for (let i = 0; i < accountnumbers.length; ++i) {
        this.balancesum.sumdebit += accountnumbers[i].account.balance.sumdebit
        this.balancesum.sumcredit += accountnumbers[i].account.balance.sumcredit
        if (accountnumbers[i].account.balance.forecast < 0) {
          this.balancesum.balancedebit += accountnumbers[i].account.balance.forecast
        } else {
          this.balancesum.balancecredit += accountnumbers[i].account.balance.forecast
        }
      }
      this.accountnumbers = accountnumbers
      this.loaded = true
    }, UIService.showRestError)
  },
  computed: {
    ...mapStores(useCondoStore),
    accountnumbersWithEntries () {
      return this.accountnumbers.filter(accountnumber => accountnumber.account.refs.history.length > 0)
    }
  }
}
</script>

<template>
  <v-card>
    <div class="account-filters pa-4">
      <v-select v-model="selectedaccount" :label="$t('accounting.account')"
        :items="accounts" item-title="refs.number.label" item-value="_id" @update:model-value="switchAccount"></v-select>
      <DateField v-model="fromdate" :label="$t('accounting.fromdate')" clearable @update:model-value="refreshEntries"></DateField>
      <DateField v-model="todate" :label="$t('accounting.todate')" clearable @update:model-value="refreshEntries"></DateField>
    </div>
    <v-card-text v-if="account && account.balance">
      <v-row>
        <v-col cols="12" sm="3">
          <v-select v-model="selectedbalance" :label="$t('accounting.balance.title')"
            :items="balances" item-title="title" item-value="key" @update:model-value="switchBalance"></v-select>
        </v-col>
        <v-col cols="12" sm="3">
          <MoneyValue :value="account.balance[selectedbalance]" colored />
        </v-col>
        <v-col cols="12" sm="6">
          <AccountChart :credit="account.balance.sumcredit" :debit="account.balance.sumdebit" />
        </v-col>
      </v-row>
    </v-card-text>
    <v-card-text class="py-0">
      <AccountingAccountHistory :condoid="condoid" :account="account" v-if="account && account.refs && account.refs.history" />
    </v-card-text>
  </v-card>
</template>
<script>
import MoneyValue from '@/components/MoneyValue.vue'
import AccountingAccountHistory from '@/components/AccountingAccountHistory.vue'
import AccountChart from '@/components/AccountChart.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  components: {
    MoneyValue,
    AccountingAccountHistory,
    AccountChart
  },
  props: ['condoid', 'exerciseid', 'numberid', 'accountid'],
  data: () => ({
    selectedaccount: undefined,
    fromdate: undefined,
    todate: undefined,
    account: undefined,
    accounts: [],
    balances: [],
    selectedbalance: 'current'
  }),
  mounted: function () {
    this.balances = [
      { title: this.$t('accounting.balance.current'), key: 'current' },
      { title: this.$t('accounting.balance.forecast'), key: 'forecast' }
    ]

    if (this.condoid) {
      if (this.accountid) {
        this.selectedaccount = this.accountid
        this.switchAccount()
      }
      CondominiumService.getAccountingAccounts(this.condoid, this.exerciseid, true).then(
        (accounts) => {
          this.accounts = accounts
          if (!this.accountid && accounts.length > 0) {
            this.selectedaccount = accounts[0]._id
            this.switchAccount()
          }
        },
        UIService.showRestError
      )
    }
  },
  methods: {
    switchAccount () {
      CondominiumService.getAccountingAccount(this.condoid, this.selectedaccount, true, this.getEntriesOptions()).then(
        (account) => {
          this.account = account
        },
        UIService.showRestError
      )
    },
    getEntriesOptions () {
      let statefilter = 'confirmed'
      if (this.selectedbalance === 'forecast') {
        statefilter = undefined
      }
      return {
        fromdate: this.fromdate,
        todate: this.todate,
        state: statefilter
      }
    },
    refreshEntries () {
      this.switchAccount()
    },
    switchBalance () {
      this.refreshEntries()
    }
  }
}
</script>

<style scoped>
.account-filters {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr));
  gap: 0 16px;
}
</style>

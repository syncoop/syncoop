<template>
  <v-card>
    <v-card-title>
      <v-select v-model="selectedaccount" :label="$t('accounting.account')"
        :items="accounts" item-text="refs.number.label" item-value="_id" @change="switchAccount"></v-select>
      <v-spacer></v-spacer>
      <v-menu v-model="showMenuFromDate" :close-on-content-click="false" :nudge-right="40"
        transition="scale-transition" offset-y min-width="auto">
        <template v-slot:activator="{ on, attrs }">
          <v-text-field v-model="fromdate" :label="$t('accounting.fromdate')"
            prepend-icon="mdi-calendar" v-bind="attrs" v-on="on"></v-text-field>
        </template>
        <v-date-picker v-model="fromdate" @input="refreshEntries"></v-date-picker>
      </v-menu>
      <v-menu v-model="showMenuToDate" :close-on-content-click="false" :nudge-right="40"
        transition="scale-transition" offset-y min-width="auto">
        <template v-slot:activator="{ on, attrs }">
          <v-text-field v-model="todate" :label="$t('accounting.todate')"
            prepend-icon="mdi-calendar" v-bind="attrs" v-on="on"></v-text-field>
        </template>
        <v-date-picker v-model="todate" @input="refreshEntries"></v-date-picker>
      </v-menu>
    </v-card-title>
    <v-card-subtitle v-if="account && account.balance">
      <v-row>
        <v-col cols="3">
          <v-select v-model="selectedbalance" :label="$t('accounting.balance.title')"
            :items="balances" item-text="title" item-value="key" @change="switchBalance"></v-select>
        </v-col>
        <v-col cols="3">
          <MoneyValue :value="account.balance[selectedbalance]" colored=true />
        </v-col>
        <v-col cols="5">
          <AccountChart :credit="account.balance.sumcredit" :debit="account.balance.sumdebit" />
        </v-col>
      </v-row>
    </v-card-subtitle>
    <v-card-text class="py-0">
      <AccountingAccountHistory :condoid="condoid" :account="account" v-if="account && account.refs && account.refs.history" />
      <v-snackbar v-model="showError">{{ latestError }}</v-snackbar>
    </v-card-text>
  </v-card>
</template>
<script>
import MoneyValue from '@/components/MoneyValue.vue'
import AccountingAccountHistory from '@/components/AccountingAccountHistory.vue'
import AccountChart from '@/components/AccountChart.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  components: {
    MoneyValue,
    AccountingAccountHistory,
    AccountChart
  },
  props: ['condoid', 'exerciseid', 'numberid', 'accountid'],
  data: () => ({
    showError: false,
    showMenuFromDate: false,
    showMenuToDate: false,
    latestError: null,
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
        error => {
          this.showError = true
          this.latestError = error
        }
      )
    }
  },
  methods: {
    switchAccount () {
      CondominiumService.getAccountingAccount(this.condoid, this.selectedaccount, true, this.getEntriesOptions()).then(
        (account) => {
          this.account = account
        },
        error => {
          this.showError = true
          this.latestError = error
        }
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
      this.showMenuFromDate = false
      this.showMenuToDate = false
      this.switchAccount()
    },
    switchBalance () {
      this.refreshEntries()
    }
  }
}
</script>

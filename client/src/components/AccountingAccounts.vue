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
    <v-card-subtitle v-if="account.balance">
      <v-row>
        <v-col cols="3">
          <v-select v-model="selectedbalance" :label="$t('accounting.balance.title')"
            :items="balances" item-text="title" item-value="key" @change="switchBalance"></v-select>
        </v-col>
        <v-col cols="3">
          <MoneyValue :value="account.balance[selectedbalance]" colored=true />
        </v-col>
        <v-col cols="5">
          <AccountChart :credit="sum.credit" :debit="sum.debit" />
        </v-col>
      </v-row>
    </v-card-subtitle>
    <v-card-text class="py-0">
      <v-timeline align-top dense>
        <template v-for="(entry, index) in entries">
          <v-timeline-item class="mb-6" hide-dot :key="`${entry._id}-date`" v-if="index === 0 || entries[index - 1].date !== entry.date">
            <span>{{ new Date(entry.date).toLocaleDateString() }}</span>
          </v-timeline-item>
          <v-timeline-item v-for="(split, splitindex) in getFilteredSplits(entry)" :key="`${entry._id}-${splitindex}`" :color="getTimelineColor(entry, split)" small>
           <v-row class="pt-1">
             <v-col cols="3">
               <strong>
                <MoneyValue :value="split.debit * -1" v-if="split.debit > 0" colored=true />
                <MoneyValue :value="split.credit" v-if="split.credit > 0" colored=true />
               </strong>
             </v-col>
             <v-col>
               <strong>{{ entry.label }}</strong>
               <v-tooltip bottom>
                <template v-slot:activator="{ on, attrs }">
                  <v-icon small v-bind="attrs" v-on="on">{{ getEntryIcon(entry) }}</v-icon>
                </template>
                <span>{{ $t('accounting.entry.lastupdate') }} {{ entry.lastupdate }}</span>
               </v-tooltip>
               <div class="caption">
                 {{ $t('accounting.entry.id') }} <v-btn x-small text @click="$router.push('/condominium/' + condoid + '/accounting/exercise/' + entry.exercise + '/entry/' + entry._id)">{{ entry._id }}</v-btn>
               </div>
             </v-col>
           </v-row>
         </v-timeline-item>
       </template>
      </v-timeline>
      <label v-if="entries.length === 0">{{ $t('form.nodata') }}</label>
      <v-snackbar v-model="showError">{{ latestError }}</v-snackbar>
    </v-card-text>
  </v-card>
</template>
<script>
import MoneyValue from '@/components/MoneyValue.vue'
import AccountChart from '@/components/AccountChart.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  components: {
    MoneyValue,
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
    account: {},
    accounts: [],
    entries: [],
    balances: [],
    selectedbalance: 'current',
    sum: {
      credit: 0,
      debit: 0
    }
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
      CondominiumService.getAccountingAccount(this.condoid, this.selectedaccount, true).then(
        (account) => {
          this.account = account
          this.refreshEntries()
        },
        error => {
          this.showError = true
          this.latestError = error
        }
      )
    },
    refreshEntries () {
      this.showMenuFromDate = false
      this.showMenuToDate = false
      if (this.account.balance) {
        this.account.balance.forecast = this.account.balance.current
      }
      this.sum.credit = 0
      this.sum.debit = 0
      let statefilter = 'confirmed'
      if (this.selectedbalance === 'forecast') {
        statefilter = undefined
      }

      if (this.selectedaccount) {
        CondominiumService.getAccountingEntries(this.condoid, this.exerciseid, this.selectedaccount, this.fromdate, this.todate, statefilter).then(
          (entries) => {
            this.entries = entries

            // Re-compute forecast balance
            this.entries.forEach(entry => {
              entry.splits.forEach(split => {
                if (split.accountnumber === this.account.number) {
                  if (split.debit) {
                    this.sum.debit += split.debit
                    if (entry.state === 'draft') {
                      this.account.balance.forecast -= split.debit
                    }
                  }
                  if (split.credit) {
                    this.sum.credit += split.credit
                    if (entry.state === 'draft') {
                      this.account.balance.forecast += split.credit
                    }
                  }
                }
              })
            })
          },
          error => {
            this.showError = true
            this.latestError = error
          }
        )
      }
    },
    getFilteredSplits (entry) {
      return entry.splits.filter(split => split.accountnumber === this.account.number)
    },
    switchBalance () {
      this.refreshEntries()
    },
    getTimelineColor (entry, split) {
      const colors = []
      if (split.debit > 0) {
        colors.push('pink')
      } else if (split.credit > 0) {
        colors.push('teal')
        colors.push('lighten-3')
      } else {
        colors.push('grey')
      }
      return colors.join(' ')
    },
    getEntryIcon (entry) {
      let icon
      if (entry.state === 'confirmed') {
        icon = 'done'
      } else if (entry.state === 'canceled') {
        icon = 'close'
      } else {
        icon = 'schedule'
      }
      return icon
    }
  }
}
</script>

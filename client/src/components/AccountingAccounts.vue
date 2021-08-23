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
    <v-card-subtitle v-if="account.balance && account.balance.current !== undefined">
      <MoneyValue :value="account.balance.current" colored=true />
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
               <v-icon small>{{ getEntryIcon(entry) }}</v-icon>
               <div class="caption">
                 Id {{ entry._id }}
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
import CondominiumService from '@/services/CondominiumService'

export default {
  components: {
    MoneyValue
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
    entries: []
  }),
  mounted: function () {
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

      if (this.selectedaccount) {
        CondominiumService.getAccountingEntries(this.condoid, this.exerciseid, this.selectedaccount, this.fromdate, this.todate).then(
          (entries) => {
            this.entries = entries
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

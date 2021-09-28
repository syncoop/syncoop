<template>
  <div>
    <v-list-item two-line v-for="(entry) in filteredEntries" :key="entry.id">
      <v-list-item-action>
        <v-avatar color="secondary" size="50">
          <MoneyValue :value="entry.splits[0].debit" v-if="entry.splits[0].debit > 0" nomark=true />
          <MoneyValue :value="entry.splits[0].credit" v-if="entry.splits[0].credit > 0" nomark=true />
        </v-avatar>
      </v-list-item-action>

      <v-list-item-content>
        <v-list-item-title>
          <AccountingEntryLabel :entry="entry" />
        </v-list-item-title>
        <v-list-item-subtitle>
          <span>{{ $t('estate.title') }} {{ estate.num }}</span>
          <v-btn icon @click="$router.push('/pdf/condominium/' + condoid + '/fundraising/' + fundraisingid + '/' + item.estate)" v-if="!item.document">
           <v-icon small>send_and_archive</v-icon>
          </v-btn>
          <v-btn icon @click="$router.push('/condominium/' + condoid + '/document/' + item.document)" v-if="item.document">
           <v-icon small>file_download</v-icon>
          </v-btn>
        </v-list-item-subtitle>
      </v-list-item-content>

      <v-list-item-action>
        <v-tooltip bottom>
         <template v-slot:activator="{ on, attrs }">
          <v-btn icon @click="$router.push('/condominium/' + condoid + '/accounting/exercise/' + entry.exercise + '/entry/' + entry._id)">
           <v-icon small v-bind="attrs" v-on="on">mdi-open-in-new</v-icon>
          </v-btn>
         </template>
         <span>{{ entry._id }}</span>
        </v-tooltip>
      </v-list-item-action>

      <v-snackbar v-model="showError">{{ latestError }}</v-snackbar>
    </v-list-item>
  </div>
</template>

<script>
import MoneyValue from '@/components/MoneyValue.vue'
import AccountingEntryLabel from '@/components/AccountingEntryLabel.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'FundraisingSplitEntry',
  props: ['condoid', 'fundraisingid', 'item'],
  components: {
    MoneyValue,
    AccountingEntryLabel
  },
  data: () => ({
    showError: false,
    latestError: null,
    entries: [],
    estate: {}
  }),
  mounted: function () {
    this.item.accountingentries.forEach(accountingentry => {
      CondominiumService.getAccountingEntry(this.condoid, accountingentry).then(
        (entry) => {
          this.entries.push(entry)
        },
        error => {
          this.showError = true
          this.latestError = error
        }
      )
    })

    CondominiumService.getEstate(this.condoid, this.item.estate).then(
      (estate) => {
        this.estate = estate
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  },
  computed: {
    filteredEntries () {
      return this.entries.filter(e => e.type === 'fundraising')
    }
  }
}
</script>

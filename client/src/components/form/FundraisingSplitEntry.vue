<template>
  <v-list-item two-line :key="item">
    <v-list-item-action>
      <v-btn
        fab
        small
        depressed
        color="secondary"
      >
        <MoneyValue :value="entry.splits[0].debit" v-if="entry.splits[0].debit > 0" />
        <MoneyValue :value="entry.splits[0].credit" v-if="entry.splits[0].credit > 0" />
      </v-btn>
    </v-list-item-action>

    <v-list-item-content>
      <v-list-item-title>
        <AccountingEntryLabel :entry="entry" />
      </v-list-item-title>
      <v-list-item-subtitle>
        {{ $t('estate.title') }} {{ estate.num }}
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
</template>

<script>
import MoneyValue from '@/components/MoneyValue.vue'
import AccountingEntryLabel from '@/components/AccountingEntryLabel.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'FundraisingSplitEntry',
  props: ['condoid', 'item'],
  components: {
    MoneyValue,
    AccountingEntryLabel
  },
  data: () => ({
    showError: false,
    latestError: null,
    entry: {},
    estate: {}
  }),
  mounted: function () {
    CondominiumService.getAccountingEntry(this.condoid, this.item.accountingentry).then(
      (entry) => {
        this.entry = entry
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )

    CondominiumService.getEstate(this.condoid, this.item.estate).then(
      (estate) => {
        this.estate = estate
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  }
}
</script>

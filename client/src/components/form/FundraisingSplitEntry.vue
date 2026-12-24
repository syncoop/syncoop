<template>
  <div>
    <v-list-item lines="two" v-for="(entry) in filteredEntries" :key="entry.id">
      <template v-slot:prepend>
        <v-avatar color="secondary" size="50">
          <MoneyValue :value="entry.splits[0].debit" v-if="entry.splits[0].debit > 0" nomark />
          <MoneyValue :value="entry.splits[0].credit" v-if="entry.splits[0].credit > 0" nomark />
        </v-avatar>
      </template>

        <v-list-item-title>
          <AccountingEntryLabel :entry="entry" />
        </v-list-item-title>
        <v-list-item-subtitle>
          <span>{{ $t('estate.title') }} {{ estate.num }}</span>
          <v-btn icon variant="text" @click="$router.push('/pdf/condominium/' + condoid + '/fundraising/' + fundraisingid + '/' + item.estate + '?split=' + splitindex)" v-if="!item.document">
           <v-icon size="small">mdi-send</v-icon>
          </v-btn>
          <v-btn icon variant="text" @click="$router.push('/condominium/' + condoid + '/document/' + item.document)" v-if="item.document && canReadDocument">
           <v-icon size="small">mdi-file-download</v-icon>
          </v-btn>
        </v-list-item-subtitle>

      <template v-slot:append>
        <v-tooltip location="bottom">
         <template v-slot:activator="{ props }">
          <v-btn icon variant="text" @click="$router.push('/condominium/' + condoid + '/accounting/exercise/' + entry.exercise + '/entry/' + entry._id)">
           <v-icon size="small" v-bind="props">mdi-open-in-new</v-icon>
          </v-btn>
         </template>
         <span>{{ entry._id }}</span>
        </v-tooltip>
      </template>
    </v-list-item>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import { useCondoStore } from '@/store/condo'
import MoneyValue from '@/components/MoneyValue.vue'
import AccountingEntryLabel from '@/components/AccountingEntryLabel.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'FundraisingSplitEntry',
  props: ['condoid', 'fundraisingid', 'splitindex', 'item'],
  components: {
    MoneyValue,
    AccountingEntryLabel
  },
  data: () => ({
    entries: [],
    estate: {}
  }),
  mounted: function () {
    this.item.accountingentries.forEach(accountingentry => {
      CondominiumService.getAccountingEntry(this.condoid, accountingentry).then(
        (entry) => {
          this.entries.push(entry)
        },
        UIService.showRestError
      )
    })

    CondominiumService.getEstate(this.condoid, this.item.estate).then(
      (estate) => {
        this.estate = estate
      },
      UIService.showRestError
    )
  },
  computed: {
    ...mapStores(useAuthStore, useCondoStore),
    canReadDocument () {
      // The other co-owners don't have access to it
      return this.condoStore.hasWritePermission ||
        !!this.estate.owners?.some(owner => owner.user === this.authStore.user?._id && !owner.toDate)
    },
    filteredEntries () {
      return this.entries.filter(e => e.type === 'fundraising')
    }
  }
}
</script>

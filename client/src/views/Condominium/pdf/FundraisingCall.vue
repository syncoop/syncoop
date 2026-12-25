<template>
  <div class="w-100">
    <v-row justify="center">
      <v-col md="4">
        <h4 class="text-headline-large mb-5">{{ fundraising.label }}</h4>
        </v-col>
      </v-row>
    <v-row justify="start">
      <v-col md="4">
        <div v-if="hoa">
          {{ hoa.name }}<br />
          {{ hoa.address?.street }}<br />
          {{ hoa.address?.postalcode }} {{ hoa.address?.city }}<br />
        </div>
      </v-col>
      <v-col>
        <h5 class="text-headline-small mb-5">{{ condo.name }}</h5>
      </v-col>
      <v-col v-if="hoa && fundraisingsplit">
        <span><template v-if="hoa.address?.city">{{ hoa.address.city }}, </template>{{ $date(fundraisingsplit.requestdate) }}</span>
      </v-col>
    </v-row>
    <v-row justify="end">
      <v-col md="4">
        <div v-if="contact">
          {{ contact.firstname }} {{ contact.lastname }}<br />
          {{ contact.address?.street }}<br />
          {{ contact.address?.postalcode }} {{ contact.address?.city }}<br />
        </div>
      </v-col>
    </v-row>
    <v-row>
      <v-col md="6">
        <v-data-table
          :headers="headers"
          :items="getBudgetSplits"
          class="elevation-1"
          density="compact"
          hide-default-footer
      :items-per-page="-1"
        >
          <template v-slot:item.v-num>
            {{ estate?.num }}
          </template>
          <template v-slot:item.v-budget="{ index }">
            {{ budgets[index]?.label }}
          </template>
          <template v-slot:item.v-value="{ item }">
            <MoneyValue :value="item.credit" nomark />
          </template>
          <template v-slot:body.append>
            <tr>
              <th class="text-start"></th>
              <th class="text-start">{{ $t('fundraising.amountpdf') }}</th>
              <th class="text-start" v-if="entrysplits"><MoneyValue :value="getFundraisingcallValue" nomark /></th>
            </tr>
          </template>
        </v-data-table>
      </v-col>
    </v-row>
    <v-row v-if="estate">
      <v-col>
        <AccountingAccountHistory :condoid="condo._id" :account="account" v-if="account" view='table' />
      </v-col>
    </v-row>
    <v-row v-if="condo.region === 'fr'">
      <v-col><small>{{ $t('notice.paper_fr') }}</small></v-col>
    </v-row>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import MoneyValue from '@/components/MoneyValue.vue'
import AccountingAccountHistory from '@/components/AccountingAccountHistory.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  components: {
    MoneyValue,
    AccountingAccountHistory
  },
  data: () => ({
    condo: {},
    hoa: undefined,
    fundraising: {},
    budgets: [],
    fundraisingsplit: undefined,
    entrysplits: [],
    estate: undefined,
    account: undefined,
    headers: []
  }),
  mounted: function () {
    this.condo = this.condoStore.getCondo

    this.headers = [{
      title: this.$t('estate.num'),
      key: 'v-num',
      sortable: false
    }, {
      title: this.$t('budget.title'),
      key: 'v-budget',
      sortable: false
    }, {
      title: this.$t('accounting.value'),
      key: 'v-value',
      sortable: false
    }]

    CondominiumService.getCondoHOA(this.$route.params.condoid).then((hoa) => {
      this.hoa = hoa
    }, UIService.showRestError)

    CondominiumService.getFundraising(this.$route.params.condoid, this.$route.params.fundraisingid).then((fundraising) => {
      this.fundraising = fundraising

      for (let b = 0; b < fundraising.budgets.length; ++b) {
        CondominiumService.getBudget(this.$route.params.condoid, fundraising.budgets[b]).then((budget) => {
          this.budgets[b] = budget
        }, UIService.showRestError)
      }

      const split = fundraising.splits[Number(this.$route.query.split) || 0]
      const splitentry = split?.entries.find(e => e.estate === this.$route.params.estateid)
      if (splitentry) {
        this.fundraisingsplit = split
        splitentry.accountingentries.forEach(accountingentry => {
          CondominiumService.getAccountingEntry(this.$route.params.condoid, accountingentry).then((entry) => {
            if (entry.type === 'fundraising') {
              this.entrysplits = this.entrysplits.concat(entry.splits)
            }
          }, UIService.showRestError)
        })
      }
    }, UIService.showRestError)

    CondominiumService.getEstate(this.$route.params.condoid, this.$route.params.estateid, true).then((estate) => {
      this.estate = estate
      if (estate?.refs?.account) {
        // The account isn't stored until it has a movement, so it can only be found by its number
        const { exercise, number } = estate.refs.account
        CondominiumService.getAccountingAccountByNumber(estate.condo, exercise, number, false, { state: 'confirmed' }).then((account) => {
          this.account = account
        }, UIService.showRestError)
      }
    }, UIService.showRestError)
  },
  computed: {
    ...mapStores(useCondoStore),
    contact () {
      return this.estate?.refs?.owner?.contact
    },
    getBudgetSplits () {
      return this.entrysplits.filter(s => s.credit > 0)
    },
    getFundraisingcallValue () {
      return this.entrysplits.find(s => s.debit > 0)?.debit
    }
  }
}
</script>

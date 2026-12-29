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
          <template v-slot:item.v-num="{ item }">
            {{ item.num }}
          </template>
          <template v-slot:item.v-budget="{ item }">
            {{ budgets[item.budget]?.label }}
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
    <v-row v-for="{ estate, account } in lots" :key="estate._id">
      <v-col>
        <h5 v-if="lots.length > 1">{{ $t('estate.num') }} {{ estate.num }}</h5>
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
    lots: [],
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
      this.fundraisingsplit = split
      const condoid = this.$route.params.condoid
      const ids = this.$route.params.estateid.split(',')
      return Promise.all(ids.map(async id => {
        const call = split.entries.find(item => item.estate === id)
        const [estate, entry] = await Promise.all([
          CondominiumService.getEstate(condoid, id, true),
          CondominiumService.getAccountingEntry(condoid, call.accountingentries[0])
        ])
        const { exercise, number } = estate.refs?.account || {}
        const account = exercise && await CondominiumService.getAccountingAccountByNumber(condoid, exercise, number, false, { state: 'confirmed' })
        return { estate, account, splits: entry.splits.map((line, index) => ({ ...line, num: estate.num, budget: index - 1 })) }
      }))
    }).then(lots => {
      this.lots = lots
      this.entrysplits = lots.flatMap(lot => lot.splits)
    }).catch(UIService.showRestError)
  },
  computed: {
    ...mapStores(useCondoStore),
    contact () {
      return this.lots[0]?.estate.refs?.owner?.contact
    },
    getBudgetSplits () {
      return this.entrysplits.filter(s => s.credit > 0)
    },
    getFundraisingcallValue () {
      return this.entrysplits.reduce((sum, line) => sum + Math.round((line.debit || 0) * 100), 0) / 100
    }
  }
}
</script>

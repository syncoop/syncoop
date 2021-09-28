<template>
  <v-flex xs12>
    <v-row justify="center">
      <v-col md="4">
        <h4 class="v-heading text-h4 mb-5">{{ this.fundraising.label }}</h4>
        </v-col>
      </v-row>
    <v-row justify="start">
      <v-col md="4">
        <div v-if="hoa">
          {{ hoa.name }}<br />
          {{ hoa.address.street }}<br />
          {{ hoa.address.postalcode }} {{ hoa.address.city }}<br />
        </div>
      </v-col>
      <v-col>
        <h5 class="v-heading text-h5 mb-5">{{ this.condo.name }}</h5>
      </v-col>
      <v-col v-if="hoa && fundraisingsplit">
        <span>{{ hoa.address.city }}, {{ new Date(fundraisingsplit.requestdate).toLocaleDateString() }}</span>
      </v-col>
    </v-row>
    <v-row justify="end">
      <v-col md="4">
        <div v-if="estate">
          {{ estate.refs.owner.contact.firstname }} {{ estate.refs.owner.contact.lastname }}<br />
          {{ estate.refs.owner.contact.address.street }}<br />
          {{ estate.refs.owner.contact.address.postalcode }} {{ estate.refs.owner.contact.address.city }}<br />
        </div>
      </v-col>
    </v-row>
    <v-row>
      <v-col md="6">
        <v-data-table
          :headers="headers"
          :items="getBudgetSplits"
          class="elevation-1"
          dense
          :hide-default-footer="true"
          disable-pagination
        >
          <template v-slot:item.v-num="{ }">
            {{ estate.num }}
          </template>
          <template v-slot:item.v-budget="{ item, index }">
            {{ budgets[index].label }}
          </template>
          <template v-slot:item.v-value="{ item }">
            <MoneyValue :value="item.value" />
          </template>
          <template slot="body.append">
            <tr>
              <th class="text-start"></th>
              <th class="text-start">{{ $t('fundraising.amountpdf') }}</th>
              <th class="text-start" v-if="entrysplits"><MoneyValue :value="getFundraisingcallValue" nomark=true /></th>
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
  </v-flex>
</template>

<script>
import MoneyValue from '@/components/MoneyValue.vue'
import AccountingAccountHistory from '@/components/AccountingAccountHistory.vue'
import CondominiumService from '@/services/CondominiumService'
import HOAService from '@/services/HOAService'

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
    headers: [],
    showError: false,
    latestError: null
  }),
  mounted: function () {
    this.condo = this.$store.getters['condo/getCondo']

    this.headers = [{
      text: this.$t('estate.num'),
      value: 'v-num',
      sortable: false
    }, {
      text: this.$t('budget.title'),
      value: 'v-budget',
      sortable: false
    }, {
      text: this.$t('accounting.value'),
      value: 'v-value',
      sortable: false
    }]

    HOAService.getHOA(this.condo.hoa).then(
      (hoa) => {
        this.hoa = hoa
      }, error => {
        this.showError = true
        this.latestError = error
      }
    )

    CondominiumService.getFundraising(this.$route.params.condoid, this.$route.params.fundraisingid).then(
      (fundraising) => {
        this.fundraising = fundraising

        for (let b = 0; b < fundraising.budgets.length; ++b) {
          CondominiumService.getBudget(this.$route.params.condoid, fundraising.budgets[b]).then((budget) => {
            this.budgets[b] = budget
          }, error => {
            this.showError = true
            this.latestError = error
          })
        }

        let i = 0
        let splitentry
        do {
          splitentry = fundraising.splits[i++].entries.find(e => e.estate === this.$route.params.estateid && !e.document)
        } while (!splitentry && i < fundraising.splits.length)

        if (splitentry) {
          this.fundraisingsplit = fundraising.splits[i - 1]
          splitentry.accountingentries.forEach(accountingentry => {
            CondominiumService.getAccountingEntry(this.$route.params.condoid, accountingentry).then((entry) => {
              if (entry.type === 'fundraising') {
                this.entrysplits = this.entrysplits.concat(entry.splits)
              }
            })
          })
        }
      }, error => {
        this.showError = true
        this.latestError = error
      }
    )

    CondominiumService.getEstate(this.$route.params.condoid, this.$route.params.estateid, true).then(
      (estate) => {
        this.estate = estate
        if (estate) {
          CondominiumService.getAccountingAccount(estate.condo, estate.refs.account._id, false, { state: 'confirmed' }).then((account) => {
            this.account = account
          })
        }
      }, error => {
        this.showError = true
        this.latestError = error
      }
    )
  },
  computed: {
    getBudgetSplits () {
      return this.entrysplits.filter(s => s.debit > 0)
    },
    getFundraisingcallValue () {
      return this.entrysplits.find(s => s.credit > 0).value
    }
  }
}
</script>

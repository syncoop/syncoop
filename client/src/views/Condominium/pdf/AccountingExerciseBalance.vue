<template>
  <v-flex xs12>
    <v-row>
      <h5 class="v-heading text-h5 mb-5">{{ $t('accounting.ledger') }} - {{ exercise.label }}</h5>
      <v-spacer />
      <span class="text-subtitle mb-5">{{ condo.name }}</span>
    </v-row>
    <v-data-table
      :headers="headers"
      :items="accountnumbersWithEntries"
      class="elevation-1"
      dense
      :hide-default-footer="true"
      disable-pagination
      :sort-by="['code']"
    >
      <template v-slot:item.v-num="{ item }">
        <span>{{ item.code }} {{ item.label }}</span>
      </template>
      <template v-slot:item.v-initialbalance="{ item }">
        <span><MoneyValue :value="item.account.balance.initial" nomark=true /></span>
      </template>
      <template v-slot:item.v-sumdebit="{ item }">
        <span><MoneyValue :value="item.account.balance.sumdebit" nomark=true /></span>
      </template>
      <template v-slot:item.v-sumcredit="{ item }">
        <span><MoneyValue :value="item.account.balance.sumcredit" nomark=true /></span>
      </template>
      <template v-slot:item.v-balancedebit="{ item }">
        <span><MoneyValue :value="item.account.balance.forecast * -1" nomark=true v-if="item.account.balance.forecast < 0" /></span>
      </template>
      <template v-slot:item.v-balancecredit="{ item }">
        <span><MoneyValue :value="item.account.balance.forecast" nomark=true v-if="item.account.balance.forecast >= 0" /></span>
      </template>
      <template slot="body.append">
        <tr class="font-weight-bold">
          <th class="text-start"></th>
          <th class="text-start">{{ $t('accounting.total') }}</th>
          <th class="text-start"></th>
          <th class="text-start"><MoneyValue :value="balancesum.sumdebit" nomark=true /></th>
          <th class="text-start"><MoneyValue :value="balancesum.sumcredit" nomark=true /></th>
          <th class="text-start"><MoneyValue :value="balancesum.balancedebit * -1" nomark=true /></th>
          <th class="text-start"><MoneyValue :value="balancesum.balancecredit" nomark=true /></th>
        </tr>
      </template>
    </v-data-table>
  </v-flex>
</template>

<script>
import MoneyValue from '@/components/MoneyValue.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  components: {
    MoneyValue
  },
  data: () => ({
    condo: undefined,
    exercise: undefined,
    accountnumbers: [],
    headers: [],
    expanded: [],
    balancesum: {
      sumdebit: 0,
      sumcredit: 0,
      balancedebit: 0,
      balancecredit: 0
    },
    showError: false,
    latestError: null
  }),
  mounted: function () {
    this.condo = this.$store.getters['condo/getCondo']

    this.headers = [{
      text: this.$t('accounting.number'),
      value: 'v-num',
      sortable: false
    }, {
      text: this.$t('accounting.label'),
      value: 'label',
      sortable: false
    }, {
      text: this.$t('accounting.balance.initial'),
      value: 'v-initialbalance',
      sortable: false
    }, {
      text: this.$t('accounting.sum') + ' ' + this.$t('accounting.debit'),
      value: 'v-sumdebit',
      sortable: false
    }, {
      text: this.$t('accounting.sum') + ' ' + this.$t('accounting.credit'),
      value: 'v-sumcredit',
      sortable: false
    }, {
      text: this.$t('accounting.balance.title') + ' ' + this.$t('accounting.debit'),
      value: 'v-balancedebit',
      sortable: false
    }, {
      text: this.$t('accounting.balance.title') + ' ' + this.$t('accounting.credit'),
      value: 'v-balancecredit',
      sortable: false
    }]

    CondominiumService.getAccountingExercise(this.$route.params.condoid, this.$route.params.exerciseid).then((exercise) => {
      this.exercise = exercise
    }, error => {
      this.showError = true
      this.latestError = error
    })

    CondominiumService.getAccountingNumbers(this.$route.params.condoid, undefined, this.condo.region).then(async (accountnumbers) => {
      for (let i = 0; i < accountnumbers.length; ++i) {
        accountnumbers[i].account = await CondominiumService.getAccountingAccountByNumber(this.$route.params.condoid, this.$route.params.exerciseid, accountnumbers[i]._id, undefined, { state: 'draft' })
        this.balancesum.sumdebit += accountnumbers[i].account.balance.sumdebit
        this.balancesum.sumcredit += accountnumbers[i].account.balance.sumcredit
        if (accountnumbers[i].account.balance.forecast < 0) {
          this.balancesum.balancedebit += accountnumbers[i].account.balance.forecast
        } else {
          this.balancesum.balancecredit += accountnumbers[i].account.balance.forecast
        }
      }
      this.accountnumbers = accountnumbers
    }, error => {
      this.showError = true
      this.latestError = error
    })
  },
  computed: {
    accountnumbersWithEntries () {
      return this.accountnumbers.filter(accountnumber => accountnumber.account.refs.history.length > 0)
    }
  }
}
</script>

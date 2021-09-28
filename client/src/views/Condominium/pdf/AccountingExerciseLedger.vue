<template>
  <v-flex xs12>
    <v-row>
      <h5 class="v-heading text-h5 mb-5">{{ $t('accounting.balance.title') }} - {{ exercise.label }}</h5>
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
      <template v-slot:item="{ item }">
        <tr>
          <td :colspan="2">{{ item.code }} {{ item.label }}</td>
          <td v-if="item.account && item.account.balance.initial !== 0">{{ $t('accounting.balance.initial') }}</td>
          <td v-if="item.account && item.account.balance.initial < 0"><MoneyValue :value="item.account.balance.initial" nomark=true nozero=true nounit=true /></td>
          <td v-if="item.account && item.account.balance.initial > 0"><MoneyValue :value="item.account.balance.initial" nomark=true nozero=true nounit=true /></td>
        </tr>
        <template v-for="entry in item.account.refs.history">
          <tr v-for="(split, index) in getSplitsForAccountNumber(item._id, entry.splits)" :key="`${item._id}-${entry._id}-${index}`">
            <td></td>
            <td>
              <v-tooltip bottom>
               <template v-slot:activator="{ on, attrs }">
                 <v-btn v-bind="attrs" v-on="on" text>{{ new Date(entry.date).toLocaleDateString() }}</v-btn>
               </template>
               <span class="small">{{ entry._id }}</span>
              </v-tooltip>
            </td>
            <td>{{ entry.label }}</td>
            <td><MoneyValue :value="split.debit" nomark=true nozero=true nounit=true /></td>
            <td><MoneyValue :value="split.credit" nomark=true nozero=true nounit=true /></td>
          </tr>
        </template>
        <tr v-if="item.account">
          <th colspan="2"></th>
          <th class="text-start">{{ $t('accounting.total') }}</th>
          <th class="text-start"><MoneyValue :value="item.account.balance.sumdebit" nomark=true /></th>
          <th class="text-start"><MoneyValue :value="item.account.balance.sumcredit" nomark=true /></th>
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
      text: this.$t('accounting.date'),
      value: 'v-date',
      sortable: false
    }, {
      text: this.$t('accounting.label'),
      value: 'label',
      sortable: false
    }, {
      text: this.$t('accounting.debit'),
      value: 'debit',
      sortable: false
    }, {
      text: this.$t('accounting.credit'),
      value: 'credit',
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
      }
      this.accountnumbers = accountnumbers
    }, error => {
      this.showError = true
      this.latestError = error
    })
  },
  methods: {
    getSplitsForAccountNumber (accountnumber, splits) {
      return splits.filter(s => s.accountnumber === accountnumber)
    }
  },
  computed: {
    accountnumbersWithEntries () {
      return this.accountnumbers.filter(accountnumber => accountnumber.account.refs.history.length > 0)
    }
  }
}
</script>

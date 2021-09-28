<template>
  <div v-if="account && account.refs && account.refs.history">
    <v-timeline align-top dense v-if="view !== 'table'">
      <template v-for="(entry, index) in account.refs.history">
        <v-timeline-item class="mb-6" hide-dot :key="`${entry._id}-date`" v-if="index === 0 || account.refs.history[index - 1].date !== entry.date">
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
             <AccountingEntryLabel :entry="entry" />
             <div class="caption">
               {{ $t('accounting.entry.id') }} <v-btn x-small text @click="$router.push('/condominium/' + condoid + '/accounting/exercise/' + entry.exercise + '/entry/' + entry._id)">{{ entry._id }}</v-btn>
             </div>
           </v-col>
         </v-row>
       </v-timeline-item>
     </template>
    </v-timeline>
    <v-data-table
      :headers="headers"
      :items="account.refs.history"
      class="elevation-1"
      dense
      :hide-default-footer="true"
      disable-pagination
      v-if="view === 'table'"
    >
      <template v-slot:item.v-date="{ item }">
        <span>{{ new Date(item.date).toLocaleDateString() }}</span>
      </template>
      <template v-slot:item.v-debit="{ item }">
        <MoneyValue :value="getSumDebit(item)" nomark=true nozero=true />
      </template>
      <template v-slot:item.v-credit="{ item }">
        <MoneyValue :value="getSumCredit(item)" nomark=true nozero=true />
      </template>
      <template slot="body.prepend" v-if="account.balance.initial != 0">
        <tr>
          <td class="text-start"></td>
          <td class="text-start">{{ $t('accounting.balance.initial') }}</td>
          <td class="text-start"><MoneyValue :value="account.balance.initial" v-if="account.balance.initial < 0" nomark=true /></td>
          <td class="text-start"><MoneyValue :value="account.balance.initial" v-if="account.balance.initial > 0" nomark=true /></td>
        </tr>
      </template>
      <template slot="body.append">
        <tr class="font-weight-bold">
          <th class="text-start">{{ $t('accounting.total') }}</th>
          <th class="text-start"></th>
          <th class="text-start"><MoneyValue :value="account.balance.sumdebit" nomark=true /></th>
          <th class="text-start"><MoneyValue :value="account.balance.sumcredit" nomark=true /></th>
        </tr>
      </template>
      <template slot="body.append">
        <tr class="font-weight-bold">
          <th class="title">{{ $t('accounting.balance.title') }}</th>
          <th class="title"></th>
          <th class="title" colspan="2">
            <v-tooltip bottom>
             <template v-slot:activator="{ on, attrs }">
               <v-btn text v-bind="attrs" v-on="on"><MoneyValue :value="account.balance.sumcredit - account.balance.sumdebit" colored=true /></v-btn>
             </template>
             <span>{{ $t('accounting.balance.current') }}: {{ account.balance.current }}</span>
            </v-tooltip>
          </th>
        </tr>
      </template>
    </v-data-table>
    <label v-if="account.refs.history.length === 0">{{ $t('form.nodata') }}</label>
  </div>
</template>

<script>
import MoneyValue from '@/components/MoneyValue.vue'
import AccountingEntryLabel from '@/components/AccountingEntryLabel.vue'

export default {
  components: {
    MoneyValue,
    AccountingEntryLabel
  },
  props: ['condoid', 'account', 'view'],
  data: () => ({
    headers: []
  }),
  mounted: function () {
    this.headers = [{
      text: this.$t('accounting.date'),
      value: 'v-date',
      sortable: false
    }, {
      text: this.$t('accounting.label'),
      value: 'label',
      sortable: false
    }, {
      text: this.$t('accounting.debit'),
      value: 'v-debit',
      sortable: false
    }, {
      text: this.$t('accounting.credit'),
      value: 'v-credit',
      sortable: false
    }]
  },
  methods: {
    getFilteredSplits (entry) {
      return entry.splits.filter(split => split.accountnumber === this.account.number)
    },
    getSumCredit (entry) {
      let credit = 0
      this.getFilteredSplits(entry).forEach(s => { if (s.credit) credit += s.credit })
      return credit
    },
    getSumDebit (entry) {
      let debit = 0
      this.getFilteredSplits(entry).forEach(s => { if (s.debit) debit += s.debit })
      return debit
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
    }
  }
}
</script>

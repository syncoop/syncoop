<template>
  <div v-if="account && account.refs && account.refs.history">
    <v-timeline align="start" density="compact" side="end" v-if="view !== 'table'">
      <template v-for="(entry, index) in account.refs.history" :key="entry._id">
        <v-timeline-item class="mb-6" hide-dot v-if="index === 0 || account.refs.history[index - 1].date !== entry.date">
          <span>{{ $date(entry.date) }}</span>
        </v-timeline-item>
        <v-timeline-item v-for="(split, splitindex) in getFilteredSplits(entry)" :key="`${entry._id}-${splitindex}`" :dot-color="getTimelineColor(entry, split)" size="small">
         <v-row class="pt-1">
           <v-col cols="12" sm="3">
             <strong class="text-no-wrap">
              <MoneyValue :value="split.debit * -1" v-if="split.debit > 0" colored />
              <MoneyValue :value="split.credit" v-if="split.credit > 0" colored />
             </strong>
           </v-col>
           <v-col>
             <AccountingEntryLabel :entry="entry" />
             <div class="text-body-small">
               {{ $t('accounting.entry.id') }} <v-btn size="x-small" variant="text" @click="$router.push('/condominium/' + condoid + '/accounting/exercise/' + entry.exercise + '/entry/' + entry._id)">{{ entry._id }}</v-btn>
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
      density="compact"
      hide-default-footer
      :items-per-page="-1"
      v-if="view === 'table'"
    >
      <template v-slot:item.v-date="{ item }">
        <span>{{ $date(item.date) }}</span>
      </template>
      <template v-slot:item.v-debit="{ item }">
        <MoneyValue :value="getSumDebit(item)" nomark nozero />
      </template>
      <template v-slot:item.v-credit="{ item }">
        <MoneyValue :value="getSumCredit(item)" nomark nozero />
      </template>
      <template v-slot:body.prepend v-if="account.balance.initial != 0">
        <tr>
          <td class="text-start"></td>
          <td class="text-start">{{ $t('accounting.balance.initial') }}</td>
          <td class="text-start"><MoneyValue :value="account.balance.initial" v-if="account.balance.initial < 0" nomark /></td>
          <td class="text-start"><MoneyValue :value="account.balance.initial" v-if="account.balance.initial > 0" nomark /></td>
        </tr>
      </template>
      <template v-slot:body.append>
        <tr class="font-weight-bold">
          <th class="text-start">{{ $t('accounting.total') }}</th>
          <th class="text-start"></th>
          <th class="text-start"><MoneyValue :value="account.balance.sumdebit" nomark /></th>
          <th class="text-start"><MoneyValue :value="account.balance.sumcredit" nomark /></th>
        </tr>
        <tr class="font-weight-bold">
          <th class="text-title-large">{{ $t('accounting.balance.title') }}</th>
          <th class="text-title-large"></th>
          <th class="text-title-large" colspan="2">
            <v-tooltip location="bottom">
             <template v-slot:activator="{ props }">
               <v-btn variant="text" v-bind="props"><MoneyValue :value="account.balance.sumcredit - account.balance.sumdebit" colored /></v-btn>
             </template>
             <span>{{ $t('accounting.balance.current') }}: <MoneyValue :value="account.balance.current" nomark /></span>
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
      title: this.$t('accounting.date'),
      key: 'v-date',
      sortable: false
    }, {
      title: this.$t('accounting.label'),
      key: 'label',
      sortable: false
    }, {
      title: this.$t('accounting.debit'),
      key: 'v-debit',
      sortable: false
    }, {
      title: this.$t('accounting.credit'),
      key: 'v-credit',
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
      if (split.debit > 0) {
        return 'pink'
      }
      return split.credit > 0 ? 'teal-lighten-3' : 'grey'
    }
  }
}
</script>

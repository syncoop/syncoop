<template>
  <v-card v-if="items.length > 0" :title="$t('sci.aid.title')">
    <v-card-text>
      <div v-for="{ key, title, text, months, done, value } in items" :key="key" class="mb-4">
        <div class="d-flex flex-wrap align-center ga-2">
          <v-icon :color="done ? 'success' : 'warning'">{{ done ? 'mdi-check-circle' : 'mdi-alert-circle-outline' }}</v-icon>
          <strong>{{ title }}</strong>
          <v-spacer></v-spacer>
          <v-btn v-if="!done || key !== 'settled'" size="small" :variant="done ? 'text' : 'tonal'" :color="done ? undefined : 'primary'" :disabled="sending" @click="$emit('change', { step: key, done: !done, value })">{{ $t('sci.aid.' + (done ? 'undo' : (key === 'rent' ? 'done' : 'reported'))) }}</v-btn>
        </div>
        <p class="mt-1">{{ text }}</p>
        <ul v-if="months" class="ml-6">
          <li v-for="({ label, amount }, index) in months" :key="index">{{ label }} : {{ getAmount(amount) }}</li>
        </ul>
      </div>
      <a :href="site" target="_blank" rel="noopener noreferrer">{{ $t('sci.aid.open') }}</a>
    </v-card-text>
  </v-card>
</template>

<script>
import { formatAmount } from '@/plugins/format'
import { formatDay } from '@/utils/sci'

const SITES = { caf: 'https://www.caf.fr/professionnels', msa: 'https://www.msa.fr' }

/** What the owner has to tell to the office which pays the housing benefit of the tenant. */
export default {
  name: 'LeaseAid',
  props: {
    lease: { type: Object, required: true },
    sending: Boolean
  },
  emits: ['change'],
  computed: {
    site () {
      return SITES[this.lease.aid.office]
    },
    items () {
      const { rent, arrears, settled, departure } = this.lease.aidstate
      const text = (key, values) => this.$t('sci.aid.' + key, values)
      return [
        rent && {
          key: 'rent', title: text('rent', { year: rent.year }), done: rent.done, value: rent.year,
          text: rent.done ? text('rent_done', { year: rent.year }) : text('rent_text', { rent: this.getAmount(rent.rent), charges: this.getAmount(rent.charges) })
        },
        arrears && (arrears.reported || this.lease.aidstate.reminder === 'aid_arrears') && {
          key: 'arrears', title: text('arrears'), done: !!arrears.reported, months: arrears.months,
          text: arrears.reported ? text('arrears_done', { date: formatDay(arrears.reported) }) : text(this.lease.aid.direct ? 'arrears_direct' : 'arrears_free', { since: formatDay(arrears.since), limit: formatDay(arrears.limit) })
        },
        settled && { key: 'settled', title: text('settled'), text: text('settled_text', { date: formatDay(settled.reported) }) },
        departure && { key: 'departure', title: text('departure'), done: departure.done, text: departure.done ? text('departure_done') : text('departure_text', { date: formatDay(departure.date) }) }
      ].filter(Boolean)
    }
  },
  methods: {
    getAmount: value => formatAmount(value) + ' €'
  }
}
</script>

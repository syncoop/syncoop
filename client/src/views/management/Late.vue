<template>
  <div class="w-100">
    <h3 class="text-headline-large mb-5">{{ $t('late.title') }}</h3>
    <p class="mb-4">{{ $t(condoStore.isSCI ? 'late.help_sci' : 'late.help') }}</p>
    <v-card>
      <div class="d-flex flex-wrap ga-4 pa-4 align-center">
        <v-switch v-model="all" :label="$t('late.all')" color="primary" density="compact" hide-details></v-switch>
        <v-spacer></v-spacer>
        <template v-if="canWrite">
          <v-btn v-for="kind in kinds.filter(value => getWaiting(value).length > 0)" :key="kind" color="primary" variant="tonal" :disabled="sending" @click="ask(kind, getWaiting(kind))">{{ $t('late.every.' + kind, { count: getWaiting(kind).length }) }}</v-btn>
        </template>
      </div>
      <v-expansion-panels v-if="shown.length > 0" variant="accordion">
        <v-expansion-panel v-for="item in shown" :key="item.target">
          <v-expansion-panel-title>
            <div class="d-flex flex-wrap ga-3 align-center w-100 pr-4">
              <strong>{{ item.label }}</strong>
              <v-chip v-if="item.step" size="small" :color="item.step === 'before' ? undefined : 'orange-darken-4'">{{ $t('late.steps.' + item.step) }}</v-chip>
              <v-spacer></v-spacer>
              <span v-if="item.late > 0" class="text-red">{{ $t('late.since', { amount: formatAmount(item.late), date: formatDay(item.since) }) }}</span>
              <span v-else-if="item.upcoming.length > 0">{{ $t('late.upcoming', { amount: formatAmount(item.upcoming[0].remaining), date: formatDay(item.upcoming[0].duedate) }) }}</span>
              <span v-else>{{ $t('late.none') }}</span>
            </div>
          </v-expansion-panel-title>
          <v-expansion-panel-text>
            <v-table v-if="item.lines.length > 0" density="compact">
              <thead><tr><th>{{ $t('sci.duedate') }}</th><th>{{ $t('sci.label') }}</th><th class="text-right">{{ $t('sci.amount') }}</th><th class="text-right">{{ $t('late.remaining') }}</th></tr></thead>
              <tbody>
                <tr v-for="(line, index) in item.lines" :key="index">
                  <td>{{ formatDay(line.duedate) }}</td><td>{{ getLabel(line) }}</td>
                  <td class="text-right"><MoneyValue :value="line.amount" nomark /></td><td class="text-right"><MoneyValue :value="line.remaining" nomark /></td>
                </tr>
              </tbody>
            </v-table>
            <h4 v-if="item.history.length > 0" class="text-title-medium mt-4">{{ $t('late.history') }}</h4>
            <div v-for="reminder in item.history" :key="reminder._id">
              {{ formatDay(reminder.date) }}: {{ $t('late.kinds.' + reminder.kind) }}, {{ formatAmount(reminder.amount) }} €<template v-if="reminder.channels?.length"> ({{ reminder.channels.map(channel => $t('sms.' + channel)).join(', ') }})</template>
              <v-btn v-if="reminder.document" size="small" variant="text" @click="$router.push(link + 'document/' + reminder.document)">{{ $t('late.open') }}</v-btn>
            </div>
            <template v-if="item.fees.length > 0">
              <h4 class="text-title-medium mt-4">{{ $t('late.fees') }}</h4>
              <div v-for="fee in item.fees" :key="fee._id">
                {{ formatDay(fee.date) }}: {{ fee.label }}, {{ formatAmount(fee.amount) }} €
                <v-chip v-if="fee.rate" size="small" color="orange-darken-4">{{ $t('late.rate_states.' + fee.rate) }}</v-chip>
                <v-btn v-if="canWrite" icon="mdi-delete" size="small" variant="text" :title="$t('form.remove')" @click="askDelete(fee.label, '/late/fee/' + fee._id)"></v-btn>
              </div>
            </template>
            <v-alert v-if="item.step === 'legal'" type="warning" variant="tonal" density="compact" class="mt-4">{{ $t(condoStore.isSCI ? 'late.legal_sci' : 'late.legal') }}</v-alert>
            <v-alert v-if="!item.payer" type="info" variant="tonal" density="compact" class="mt-4">{{ $t('late.nobody') }}</v-alert>
            <div v-else-if="canWrite" class="mt-4 d-flex flex-wrap ga-2">
              <v-btn v-if="item.late === 0 && item.upcoming.length > 0" size="small" variant="tonal" :disabled="sending" @click="ask('before', [item])">{{ $t('late.kinds.before') }}</v-btn>
              <template v-if="item.late > 0">
                <v-btn size="small" variant="tonal" :disabled="sending" @click="ask('friendly', [item])">{{ $t('late.kinds.friendly') }}</v-btn>
                <v-btn size="small" variant="tonal" :disabled="sending" @click="ask('formal', [item])">{{ $t('late.kinds.formal') }}</v-btn>
              </template>
              <template v-if="item.rights">
                <v-btn size="small" variant="tonal" :disabled="sending" @click="askInterest(item)">{{ $t('late.interest') }}</v-btn>
                <v-btn v-if="item.rights.cost" size="small" variant="tonal" :disabled="sending" @click="addCost(item)">{{ $t('late.cost') }}</v-btn>
              </template>
            </div>
          </v-expansion-panel-text>
        </v-expansion-panel>
      </v-expansion-panels>
      <v-card-text v-else-if="loaded">{{ $t('late.empty') }}</v-card-text>
    </v-card>
    <FormDialog ref="dialog" />
    <v-snackbar v-model="showDone" timeout="8000">{{ done }}</v-snackbar>
  </div>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import { formatAmount } from '@/plugins/format'
import management from '@/utils/management'
import { formatHalfYear, getHalfYears } from '@/utils/rates'
import { getToday } from '@/utils/sci'

export default {
  name: 'LatePayments',
  mixins: [management],
  components: {
    FormDialog,
    MoneyValue
  },
  data: () => ({
    items: [],
    mobiles: { targets: {} },
    all: false,
    loaded: false,
    showDone: false,
    done: '',
    kinds: ['before', 'friendly', 'formal']
  }),
  computed: {
    shown () {
      return this.items.filter(({ late, step, target }) => this.all || late > 0 || step || target === this.$route.query.target)
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    formatAmount,
    async refresh () {
      try {
        const [items, mobiles] = await Promise.all([this.call('get', '/late'), this.canWrite ? this.call('get', '/late/mobiles') : this.mobiles])
        Object.assign(this, { items: items.sort((a, b) => b.late - a.late), mobiles })
        this.loaded = true
      } catch (error) {
        this.showError(error)
      }
    },
    getWaiting (kind) {
      return this.items.filter(({ step }) => step === kind)
    },
    getLabel ({ type, label }) {
      return this.condoStore.isSCI && type !== 'fee' ? (type === 'settlement' ? this.$t('sci.settlement', { year: label }) : this.$t('sci.rent') + ' ' + label) : label
    },
    /** A formal notice is a letter: it never leaves by text message. */
    getSmsText (kind, items) {
      const { provider, targets } = this.mobiles
      const numbers = items.flatMap(({ target }) => targets[target] || [])
      if (kind === 'formal') {
        return ''
      }
      return provider && numbers.length === 0 ? this.$t('sms.nobody') : this.$t(provider ? 'sms.help' : 'sms.connect', { name: provider, count: items.filter(({ target }) => targets[target]).length, total: items.length, numbers: numbers.join(', ') })
    },
    ask (kind, items) {
      const { provider, targets } = this.mobiles
      const hasSms = kind !== 'formal' && !!provider && items.some(({ target }) => targets[target])
      const ways = { email: ['email'], sms: ['sms'], both: ['email', 'sms'] }
      this.openForm({
        title: this.$t('late.kinds.' + kind), text: [this.$t('late.confirm.' + kind, { names: items.map(({ label }) => label).join(', ') }), this.getSmsText(kind, items)].filter(Boolean).join('\n\n'), confirm: true,
        fields: hasSms ? [{ key: 'way', label: this.$t('sms.way'), type: 'select', required: true, items: Object.keys(ways).map(value => ({ value, label: this.$t('sms.' + value) })) }] : [], values: { way: 'email' },
        save: ({ way }) => this.call('post', '/late', { kind, targets: items.map(({ target }) => target), channels: ways[way] }), saved: result => this.show(kind, result)
      })
    },
    /** The dates and the rates first, then the calculation to check. */
    async askInterest ({ target, label }) {
      const path = '/late/' + target
      const proposal = await this.run(() => this.call('post', path + '/interest', {}))
      if (!proposal) {
        return
      }
      const { notice, from, rates, proposed, rights } = proposal
      const read = ({ from, to, rate, ...values }) => ({ from, to, rate, rates: Object.fromEntries(getHalfYears(from, to).filter(half => rates[half] === undefined).map(half => [half, values['rate' + half]])) })
      this.$refs.dialog.open({
        title: this.$t('late.interest') + ' - ' + label, text: this.$t(this.condoStore.isSCI ? 'late.interest_help_sci' : 'late.interest_help'),
        fields: values => [
          { key: 'from', label: this.$t('meter.from'), type: 'date', required: true }, { key: 'to', label: this.$t('meter.to'), type: 'date', required: true },
          ...(rights.rate ? [{ key: 'rate', label: this.$t('late.rate'), type: 'number', suffix: '%', max: 30, hint: this.$t('late.rate_help') }] : []),
          ...(isFilled(values.rate) ? [] : getHalfYears(values.from, values.to).filter(half => rates[half] === undefined).map(half => ({ key: 'rate' + half, label: this.$t('late.legal_rate', { period: formatHalfYear(half) }), type: 'number', suffix: '%', max: 30, required: true, hint: this.$t(proposed[half] === undefined ? 'late.legal_rate_help' : 'late.legal_rate_found') })))
        ],
        // Already usable, but marked as not confirmed
        values: { from: (from || notice).slice(0, 10), to: getToday(), ...Object.fromEntries(Object.entries(proposed).map(([half, rate]) => ['rate' + half, rate])) },
        save: async values => ({ values: read(values), result: await this.call('post', path + '/interest', read(values)) }),
        saved: ({ values, result }) => this.openForm({
          title: this.$t('late.interest') + ' - ' + label, confirm: true,
          text: [
            ...result.segments.map(({ from, to, days, base, rate, amount, unconfirmed }) => this.$t(unconfirmed ? 'late.segment_unconfirmed' : 'late.segment', { from: this.formatDay(from), to: this.formatDay(to), days, base: formatAmount(base), rate: formatAmount(rate), amount: formatAmount(amount) })),
            '', this.$t('late.interest_confirm', { amount: formatAmount(result.amount) })
          ].join('\n'),
          save: () => this.call('post', path + '/fee', { kind: 'interest', expected: result.amount, ...values })
        })
      })
    },
    addCost ({ target, label }) {
      this.openForm({
        title: this.$t('late.cost') + ' - ' + label, text: this.$t(this.condoStore.isSCI ? 'late.cost_help_sci' : 'late.cost_help'),
        fields: [{ key: 'label', label: this.$t('manage.label'), required: true }, { key: 'amount', label: this.$t('sci.amount'), type: 'money', required: true }],
        save: values => this.call('post', '/late/' + target + '/fee', { kind: 'cost', ...values })
      })
    },
    async show (kind, { done, failed }) {
      // The formal notice still has to be sent
      if (kind === 'formal' && done.length === 1) {
        return this.$router.push(this.link + 'document/' + done[0].document)
      }
      const getReason = ({ code, message }) => (this.$te('error.codes.' + code) ? this.$t('error.codes.' + code) : message)
      this.done = [this.$t('late.done', { count: done.length }), ...failed.map(item => item.label + ': ' + getReason(item))].join('\n')
      this.showDone = true
      await this.refresh()
    }
  }
}

const isFilled = value => value !== undefined && value !== null && value !== ''
</script>

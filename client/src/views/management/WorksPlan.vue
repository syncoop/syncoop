<template>
  <div class="w-100">
    <h3 class="text-headline-large mb-5">{{ $t('worksplan.title') }}</h3>
    <p class="mb-4">{{ $t(condoStore.isSCI ? 'worksplan.help_sci' : 'worksplan.help') }}</p>
    <div v-if="canWrite" class="d-flex flex-wrap ga-3 mb-6">
      <v-btn color="primary" prepend-icon="mdi-plus" @click="edit()">{{ $t('worksplan.add') }}</v-btn>
      <v-btn variant="tonal" prepend-icon="mdi-file-document-plus" :loading="sending" @click="createDocument">{{ $t('worksplan.create') }}</v-btn>
    </div>
    <template v-if="plan">
      <v-card class="mb-6">
        <v-card-title>{{ $t('worksplan.adoption.title') }}</v-card-title>
        <v-card-text>{{ adoption }}</v-card-text>
        <v-card-actions v-if="canWrite && plan.adoption.state !== 'proposed'" class="flex-wrap">
          <v-btn v-if="plan.total > 0" color="primary" variant="text" @click="propose()">{{ $t('worksplan.propose_plan') }}</v-btn>
          <v-btn variant="text" @click="setAdoption">{{ $t('worksplan.adopted') }}</v-btn>
        </v-card-actions>
      </v-card>
      <v-card v-if="plan.fund" class="mb-6">
        <v-card-title>{{ $t('worksplan.fund.title') }}</v-card-title>
        <v-card-text>{{ $t('worksplan.fund.help') }}</v-card-text>
        <v-alert v-if="plan.fund.pausedUntil" type="info">{{ $t('reserve.paused') }} {{ plan.fund.pausedUntil.slice(0, 10) }}</v-alert>
        <v-btn v-if="condoStore.canAudit" variant="text" :to="'/condominium/' + condoStore.id + '/worksfund'">{{ $t('reserve.history') }}</v-btn>
        <v-table density="compact">
          <tbody>
            <tr v-for="key in ['balance', 'yearly', 'minimum']" :key="key"><td>{{ $t('worksplan.fund.' + key) }}</td><td class="text-right"><MoneyValue :value="plan.fund[key]" nomark /></td></tr>
            <tr v-if="plan.fund.missing > 0"><td>{{ $t('worksplan.fund.missing') }}</td><td class="text-right text-red"><MoneyValue :value="plan.fund.missing" nomark /></td></tr>
          </tbody>
        </v-table>
      </v-card>
      <v-card>
        <v-table density="compact">
          <thead><tr><th>{{ $t('worksplan.year') }}</th><th>{{ $t('manage.label') }}</th><th>{{ $t('worksplan.state') }}</th><th class="text-right">{{ $t('logbook.cost') }}</th><th></th></tr></thead>
          <tbody>
            <template v-for="{ year, works, cost, fund, tocall } in plan.years" :key="year">
              <tr>
                <th>{{ year }}</th>
                <td colspan="2" class="text-medium-emphasis"><template v-if="plan.fund && plan.total > 0">{{ $t('worksplan.left') }}: {{ formatAmount(fund) }} €<span v-if="tocall > 0" class="text-red"> - {{ $t('worksplan.tocall') }}: {{ formatAmount(tocall) }} €</span></template></td>
                <th class="text-right"><MoneyValue v-if="cost > 0" :value="cost" nomark /></th>
                <td></td>
              </tr>
              <tr v-for="item in works" :key="item._id">
                <td></td>
                <td>
                  {{ item.title }}
                  <div class="text-medium-emphasis">{{ [getPlace(item.target), item.company, formatDay(item.done || item.date)].filter(Boolean).join(' - ') }}</div>
                  <div v-if="item.note" class="text-pre-line">{{ item.note }}</div>
                  <div v-if="item.budget" class="text-medium-emphasis">{{ getFunding(item.budget) }}</div>
                </td>
                <td>
                  <v-chip size="small" :color="COLORS[item.state]">{{ $t('worksplan.states.' + item.state) }}</v-chip>
                  <div v-if="item.assembly"><router-link :to="link + 'meeting/' + item.assembly._id">{{ item.assembly.label }}</router-link></div>
                </td>
                <td class="text-right"><MoneyValue v-if="item.cost !== undefined" :value="item.cost" nomark /></td>
                <td class="text-right text-no-wrap">
                  <v-btn v-if="item.document" icon="mdi-file-document" size="small" variant="text" :title="$t('contract.document')" @click="$router.push(link + 'document/' + item.document)"></v-btn>
                  <template v-if="canWrite && item.state !== 'done'">
                    <v-btn v-if="['planned', 'refused'].includes(item.state)" icon="mdi-gavel" size="small" variant="text" :title="$t('worksplan.propose')" @click="propose(item)"></v-btn>
                    <v-btn v-if="!condoStore.isSCI && !item.budget && ['planned', 'voted'].includes(item.state)" icon="mdi-cash-plus" size="small" variant="text" :title="$t('worksplan.budget')" @click="createBudget(item)"></v-btn>
                    <v-btn icon="mdi-check" size="small" variant="text" :title="$t('logbook.complete')" @click="complete(item)"></v-btn>
                    <v-btn icon="mdi-pencil" size="small" variant="text" :title="$t('form.edit')" @click="edit(item)"></v-btn>
                    <v-btn icon="mdi-delete" size="small" variant="text" :title="$t('form.remove')" @click="askDelete(item.title, '/logbook/' + item._id)"></v-btn>
                  </template>
                </td>
              </tr>
            </template>
            <tr><th colspan="3">{{ $t('worksplan.total') }}</th><th class="text-right"><MoneyValue :value="plan.total" nomark /></th><td></td></tr>
          </tbody>
        </v-table>
      </v-card>
    </template>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import CondominiumService from '@/services/CondominiumService'
import { formatAmount } from '@/plugins/format'
import management from '@/utils/management'
import logbook from '@/utils/logbook'
import { getToday } from '@/utils/sci'

export default {
  name: 'WorksPlan',
  mixins: [management, logbook],
  components: {
    FormDialog,
    MoneyValue
  },
  data: () => ({
    COLORS: { proposed: 'blue', voted: 'green', refused: 'red', done: 'grey' },
    plan: undefined
  }),
  computed: {
    adoption () {
      const { state, date, amount, assembly } = this.plan.adoption
      return this.$t('worksplan.adoption.' + state, { date: date && this.formatDay(date), amount: formatAmount(amount || 0), label: assembly?.label })
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    formatAmount,
    async refresh () {
      try {
        const [plan] = await Promise.all([this.call('get', '/worksplan'), this.loadPlaces()])
        this.plan = plan
      } catch (error) {
        this.showError(error)
      }
    },
    getFunding (budget) {
      return [budget.label + ' (' + formatAmount(budget.amount) + ' €)', ...['called', 'loan', 'subsidy', 'worksfund', 'spent'].filter(key => budget[key] > 0).map(key => this.$t('worksplan.funding.' + key) + ': ' + formatAmount(budget[key]) + ' €')].join(' - ')
    },
    async edit (item = undefined) {
      // The line of the maintenance log has more fields than the plan
      const entry = item && await this.run(async () => (await this.call('get', '/logbook')).entries.find(({ _id }) => _id === item._id))
      if (!item || entry) {
        await this.editEntry(entry, ['planned'], { type: 'planned', date: getToday() })
      }
    },
    async propose (item = undefined) {
      const assemblies = await this.run(async () => (await CondominiumService.getAssemblies(this.condoid)).filter(({ state }) => state === 'draft'))
      if (!assemblies) {
        return
      }
      this.openForm({
        title: item ? item.title : this.$t('worksplan.propose_plan'), text: this.$t(assemblies.length > 0 ? 'worksplan.propose_help' : 'worksplan.no_draft'),
        fields: [
          { key: 'assembly', label: this.$t('worksplan.propose'), type: 'select', items: assemblies.map(({ _id, label, date }) => ({ value: _id, label: label + ' - ' + this.formatDay(date) })), required: true },
          { key: 'majority', label: this.$t('meeting.assembly.majority'), type: 'select', items: this.getItems(['simple', 'absolute', 'double', ...(this.condoStore.isSCI ? ['unanimity'] : [])], 'meeting.assembly.majority_'), required: true, hint: this.condoStore.isSCI ? undefined : this.$t('worksplan.majority_help') }
        ],
        values: { assembly: assemblies[0]?._id, majority: 'absolute' },
        save: values => this.call('post', '/worksplan' + (item ? '/' + item._id : '') + '/agenda', values)
      })
    },
    setAdoption () {
      const { state, date, amount } = this.plan.adoption
      this.openForm({
        title: this.$t('worksplan.adopted'), text: this.$t('worksplan.adopted_help'),
        fields: [{ key: 'date', label: this.$t('worksplan.adopted_date'), type: 'date' }, { key: 'amount', label: this.$t('worksplan.adopted_amount'), type: 'money' }],
        values: { date: state === 'adopted' ? date.slice(0, 10) : undefined, amount: amount ?? this.plan.total }, save: values => this.call('put', '/worksplan/adoption', values)
      })
    },
    async createBudget (item) {
      const budgets = await this.run(async () => (await this.call('get', '/budgets')).filter(({ type, finished }) => type === 'exceptional' && !finished))
      if (!budgets) {
        return
      }
      this.openForm({
        title: this.$t('worksplan.budget'), text: this.$t('worksplan.budget_help'),
        fields: ({ budget }) => [
          { key: 'budget', label: this.$t('worksplan.budget_existing'), type: 'select', items: budgets.map(({ _id, label }) => ({ value: _id, label })), hint: this.$t('worksplan.budget_existing_help') },
          ...(budget ? [] : [{ key: 'amount', label: this.$t('sci.amount'), type: 'money', required: true }])
        ],
        values: { amount: item.cost }, save: values => this.call('post', '/worksplan/' + item._id + '/budget', values)
      })
    },
    createDocument () {
      return this.openDocument('/worksplan/document')
    }
  }
}
</script>

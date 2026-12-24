<template>
  <v-card>
    <div class="d-flex flex-wrap ga-4 pa-4 align-center">
      <v-select v-model="exerciseid" :items="exercises" item-title="label" item-value="_id" :label="$t('accounting.exercise.title')" density="compact" hide-details max-width="180" @update:model-value="refresh"></v-select>
      <v-chip v-if="statements" size="small">{{ $t(statements.closed ? 'sci.accounts.closed' : 'sci.accounts.estimated') }}</v-chip>
      <v-spacer></v-spacer>
      <v-btn variant="text" :disabled="!statements" @click="download">{{ $t('sci.accounts.fec') }}</v-btn>
      <template v-if="canWrite && statements">
        <v-btn v-if="canClose" color="primary" @click="close">{{ $t('sci.accounts.close') }}</v-btn>
        <v-btn v-if="statements.closed && statements.result !== 0 && !statements.closing.allocation" color="primary" @click="allocate">{{ $t('sci.accounts.allocate') }}</v-btn>
      </template>
    </div>
    <v-card-text v-if="statements">
      <v-alert v-if="!statements.closed" type="info" variant="tonal" density="compact" class="mb-4">{{ $t('sci.accounts.estimated_help') }}</v-alert>
      <v-alert v-if="statements.assetgap !== 0 && !statements.closed && regime === 'is'" type="warning" variant="tonal" density="compact" class="mb-4">{{ $t('sci.accounts.assetgap', { amount: formatAmount(statements.assetgap) }) }}</v-alert>
      <v-row>
        <v-col cols="12" md="6" v-for="table in tables" :key="table.key">
          <h4 class="text-title-large mb-2">{{ $t('sci.accounts.' + table.key) }}</h4>
          <v-table density="compact">
            <tbody>
              <tr v-for="line in table.lines" :key="line.code">
                <td>{{ line.result ? '' : line.code }}</td><td>{{ line.result ? $t('sci.accounts.result') : line.label }}</td>
                <td class="text-right text-no-wrap"><MoneyValue :value="line.amount" nomark colored /></td>
              </tr>
              <tr><td></td><td><strong>{{ $t('sci.total') }}</strong></td><td class="text-right text-no-wrap"><strong><MoneyValue :value="statements.totals[table.key]" nomark /></strong></td></tr>
            </tbody>
          </v-table>
        </v-col>
      </v-row>
      <v-table v-if="regime === 'is'" density="compact" class="mt-6">
        <tbody>
          <tr><th>{{ $t('sci.accounts.taxable') }}</th><td class="text-right"><MoneyValue :value="statements.tax.taxable" nomark colored /></td></tr>
          <tr><th>{{ $t('sci.accounts.tax') }}</th><td class="text-right"><MoneyValue :value="statements.tax.tax" nomark /></td></tr>
          <tr v-if="statements.tax.losses > 0"><th>{{ $t('sci.accounts.losses') }}</th><td class="text-right"><MoneyValue :value="statements.tax.losses" nomark /></td></tr>
        </tbody>
      </v-table>
      <p v-if="allocation" class="mt-4">{{ $t('sci.accounts.allocation', { date: formatDay(allocation.date), dividends: formatAmount(allocation.dividends), reserves: formatAmount(allocation.reserves), carried: formatAmount(allocation.carried) }) }}</p>
      <p class="mt-4 text-medium-emphasis">{{ $t('sci.accounts.notice') }}</p>
    </v-card-text>
    <FormDialog ref="dialog" />
  </v-card>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import CondominiumService from '@/services/CondominiumService'
import SCIService from '@/services/SCIService'
import { formatAmount } from '@/plugins/format'
import sci, { getToday } from '@/utils/sci'

export default {
  name: 'AccountsTab',
  mixins: [sci],
  components: {
    FormDialog,
    MoneyValue
  },
  data: () => ({
    exercises: [],
    exerciseid: undefined,
    statements: undefined
  }),
  computed: {
    tables () {
      return ['income', 'expenses', 'assets', 'liabilities'].map(key => ({ key, lines: this.statements[key] }))
    },
    allocation () {
      return this.statements.closing?.allocation
    },
    canClose () {
      const { closed, exercise } = this.statements
      return !closed && exercise.state === 'opened' && exercise.todate.slice(0, 10) < getToday()
    }
  },
  mounted: async function () {
    try {
      const exercises = await CondominiumService.getAccountingExercises(this.condoid)
      this.exercises = exercises.filter(({ state }) => state !== 'canceled').sort((a, b) => b.fromdate.localeCompare(a.fromdate))
      // The oldest one to close, or the current one
      this.exerciseid = (this.exercises.findLast(({ state }) => state === 'opened') || this.exercises[0])?._id
      await this.refresh()
    } catch (error) {
      this.showError(error)
    }
  },
  methods: {
    formatAmount,
    async refresh () {
      try {
        this.statements = this.exerciseid && await this.get('/statements/' + this.exerciseid)
      } catch (error) {
        this.showError(error)
      }
    },
    close () {
      this.openForm({
        title: this.$t('sci.accounts.close'),
        text: this.$t('sci.accounts.close_help_' + this.regime),
        fields: this.regime === 'is' ? [{ key: 'adjustments', label: this.$t('sci.accounts.adjustments'), type: 'money', min: null, hint: this.$t('sci.accounts.adjustments_help') }] : [],
        save: values => SCIService.put(this.condoid, '/statements/' + this.exerciseid + '/close', values)
      })
    },
    allocate () {
      const profit = this.statements.result > 0
      this.openForm({
        title: this.$t('sci.accounts.allocate'),
        text: this.$t(profit ? 'sci.accounts.allocate_help' : 'sci.accounts.allocate_loss', { amount: formatAmount(this.statements.result) }),
        fields: [
          { key: 'date', label: this.$t('sci.accounts.allocate_date'), type: 'date', required: true },
          ...(profit ? [
            { key: 'dividends', label: this.$t('sci.accounts.dividends'), type: 'money' },
            { key: 'reserves', label: this.$t('sci.accounts.reserves'), type: 'money' }
          ] : [])
        ],
        values: { date: getToday() },
        save: values => SCIService.put(this.condoid, '/statements/' + this.exerciseid + '/allocation', values)
      })
    },
    async download () {
      try {
        const { filename, content } = await this.get('/statements/' + this.exerciseid + '/entries')
        const link = document.createElement('a')
        link.href = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }))
        link.download = filename
        link.click()
        URL.revokeObjectURL(link.href)
      } catch (error) {
        this.showError(error)
      }
    }
  }
}
</script>

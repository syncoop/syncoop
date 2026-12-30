<template>
  <v-card>
    <div class="d-flex flex-wrap ga-4 pa-4 align-center">
      <v-select v-model="year" :items="years" :label="$t('sci.year')" density="compact" hide-details max-width="140" @update:model-value="refresh"></v-select>
      <v-spacer></v-spacer>
      <template v-if="canWrite">
        <v-btn variant="text" @click="adjust">{{ $t('sci.income.adjust') }}</v-btn>
        <v-btn color="primary" :disabled="sending || !income" :loading="sending" @click="createDocument">{{ $t('sci.income.document') }}</v-btn>
      </template>
    </div>
    <v-card-text v-if="income?.unfurnished === false">{{ $t('sci.unfurnished.none') }}</v-card-text>
    <v-card-text v-else-if="income">
      <v-alert v-if="income.drafts > 0" type="warning" variant="tonal" density="compact" class="mb-4">{{ $t('sci.income.drafts', { count: income.drafts }) }}</v-alert>
      <v-alert v-if="income.unassigned" type="warning" variant="tonal" density="compact" class="mb-4">{{ $t(isOwner && income.furnished ? 'sci.unfurnished.unassigned' : 'sci.income.unassigned_help') }}</v-alert>
      <v-alert v-if="income.flatrate && income.owners?.some(({ allowed }) => !allowed)" type="warning" variant="tonal" density="compact" class="mb-4">{{ $t('sci.unfurnished.refused', { limit: formatAmount(income.limit) + ' €' }) }}</v-alert>
      <v-alert v-if="income.commercial" :type="['ok', 'none'].includes(income.commercial.state) ? 'info' : 'warning'" variant="tonal" density="compact" class="mb-4">
        {{ $t('sci.furnished.share', { share: formatPercent(income.commercial.share), average: formatPercent(income.commercial.average) }) }} {{ $t('sci.furnished.share_' + income.commercial.state) }}
      </v-alert>
      <div class="overflow-x-auto"><TaxSummary :income="income" /></div>
    </v-card-text>
    <FormDialog ref="dialog" />
  </v-card>
</template>

<script>
import { demo } from '@/demo'
import FormDialog from '@/components/FormDialog.vue'
import TaxSummary from '@/components/sci/TaxSummary.vue'
import SCIService from '@/services/SCIService'
import { formatAmount, formatPercent } from '@/plugins/format'
import sci, { getFormLine } from '@/utils/sci'

const LINES = ['2', '3', '4', '10', '11', '14', '15']

export default {
  name: 'IncomeTab',
  mixins: [sci],
  components: {
    FormDialog,
    TaxSummary
  },
  data: () => ({
    year: demo.year ?? new Date().getFullYear() - (new Date().getMonth() < 6 ? 1 : 0),
    income: undefined
  }),
  computed: {
    years () {
      if (demo.year) return [demo.year]
      const year = new Date().getFullYear()
      return Array.from({ length: 5 }, (_, index) => year - index)
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    formatAmount,
    formatPercent,
    async refresh () {
      try {
        this.income = await this.get('/income/' + this.year)
      } catch (error) {
        this.showError(error)
      }
    },
    /** One amount by line and property. */
    adjust () {
      const properties = this.income.properties.filter(({ property }) => property)
      const find = (line, property) => this.income.adjustments.find(item => item.line === line && item.property === property)?.amount
      const keys = properties.flatMap(({ property, label }) => LINES.map(line => ({ key: line + ':' + property, line, property, label })))
      this.openForm({
        title: this.$t('sci.income.adjust'),
        text: this.$t('sci.income.adjust_help'),
        fields: [
          ...(this.isOwner ? [
            { key: 'flatrate', label: this.$t('sci.unfurnished.regime'), type: 'select', items: ['auto', 'micro', 'real'].map(value => ({ value, label: this.$t('sci.unfurnished.regime_' + value) })), hint: this.$t('sci.unfurnished.regime_help', { limit: formatAmount(this.income.limit) + ' €' }) },
            { key: 'energyworks', label: this.$t('sci.unfurnished.energyworks'), hint: this.$t('sci.unfurnished.energyworks_help'), type: 'money' }
          ] : []),
          ...(this.isOwner ? [] : [{ key: 'prorata', label: this.$t('sci.income.prorata'), hint: this.$t('sci.income.prorata_help'), type: 'checkbox' }]),
          ...keys.map(({ key, line, label }) => ({ key, type: 'money', min: null, label: label + ' - ' + getFormLine(line, this.isOwner) + ' ' + this.$t('sci.income.line_' + line) }))
        ],
        values: { flatrate: { true: 'micro', false: 'real' }[this.income.flatrate] || 'auto', energyworks: this.income.energyworks, prorata: this.income.prorata, ...Object.fromEntries(keys.map(({ key, line, property }) => [key, find(line, property)])) },
        save: values => SCIService.put(this.condoid, '/income/' + this.year, {
          ...(this.isOwner && { flatrate: { micro: true, real: false }[values.flatrate], energyworks: Number(values.energyworks) || undefined }), prorata: values.prorata, adjustments: keys.filter(({ key }) => Number(values[key])).map(({ key, line, property }) => ({ line, property, amount: Number(values[key]) }))
        })
      })
    },
    async createDocument () {
      const result = await this.run(() => SCIService.post(this.condoid, '/income/' + this.year + '/document'))
      if (result) {
        this.$router.push('/condominium/' + this.condoid + '/document/' + result.document)
      }
    }
  }
}
</script>

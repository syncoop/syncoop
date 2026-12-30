<template>
  <v-btn variant="text" @click="open">{{ $t('accounting.fecImport.title') }}</v-btn>
  <v-dialog v-model="visible" max-width="950" scrollable :persistent="busy">
    <v-card>
      <v-card-title>{{ $t('accounting.fecImport.title') }}</v-card-title>
      <v-card-text>
        <v-alert type="info" variant="tonal" class="mb-4">{{ $t('accounting.fecImport.help') }}</v-alert>
        <v-alert v-if="success" type="success" class="mb-3">{{ $t('accounting.fecImport.success') }}</v-alert>
        <v-file-input multiple :model-value="files" accept=".txt,.fec,.csv" :disabled="busy" :label="$t('accounting.fecImport.files')"
          show-size counter @update:model-value="select" />
        <v-alert v-if="tooLarge" type="error">{{ $t('accounting.fecImport.size') }}</v-alert>
        <template v-if="report">
          <v-card v-for="(year, i) in report.periods" :key="i" variant="outlined" class="pa-3 mb-3">
            <strong>{{ year.filename }}</strong>
            <div v-if="year.siren">SIREN {{ year.siren }}</div>
            <div class="d-flex flex-wrap ga-3 mt-3">
              <v-text-field v-for="field in ['from', 'to']" :key="field" v-model="periods[year.hash][field]"
                :label="$t('accounting.fecImport.' + field)" type="date" density="compact" :disabled="busy" hide-details @update:model-value="reviewed = false" />
            </div>
            <p v-if="year.count" class="mt-2">{{ $t('accounting.fecImport.summary', { count: year.count, amount: money(year.debit) }) }}</p>
            <p v-if="reviewed && year.openingChecked">{{ $t('accounting.fecImport.checked') }}</p>
            <p v-if="reviewed && !year.openingChecked" class="text-medium-emphasis">{{ $t('accounting.fecImport.unchecked') }}</p>
            <div v-for="(issue, j) in year.issues" :key="j" class="text-error">
              <strong v-if="issue.line">{{ $t('accounting.checks.line', { line: issue.line }) }} · </strong>
              {{ $t('accounting.checks.' + issue.code) }} {{ issue.field }}
            </div>
          </v-card>
          <v-expansion-panels v-if="report.mapping.length" :model-value="unmapped ? 0 : undefined">
            <v-expansion-panel :title="$t('accounting.fecImport.mapping', { count: unmapped })">
              <v-expansion-panel-text>
                <v-autocomplete v-for="row in report.mapping" :key="row.source" v-model="mapping[row.source]"
                  :items="choices(row)" item-title="name" item-value="_id" :disabled="busy"
                  :label="row.source + ' · ' + row.label" density="compact" :error="!mapping[row.source]" hide-details class="my-3"
                  @update:model-value="reviewed = false" />
              </v-expansion-panel-text>
            </v-expansion-panel>
          </v-expansion-panels>
          <v-checkbox v-if="reviewed && report.valid" v-model="confirmed" :disabled="busy" :label="$t('accounting.fecImport.confirm')" />
        </template>
        <template v-if="history.length">
          <h3 class="mt-5">{{ $t('accounting.fecImport.history') }}</h3>
          <div v-for="item in history" :key="item.exercise" class="my-2">
            <div>{{ $date(item.from) }} – {{ $date(item.to) }} · {{ item.filename }}</div>
            <v-btn v-for="(route, key) in { ledger: 'ledger', trialbalance: 'balance' }" :key="key" variant="text"
              :to="'/pdf/condominium/' + condoid + '/accounting/exercise/' + item.exercise + '/' + route">{{ $t('accounting.' + key) }}</v-btn>
            <v-btn variant="text" @click="original(item)">{{ $t('accounting.fecImport.original') }}</v-btn>
          </div>
        </template>
      </v-card-text>
      <v-card-actions class="flex-wrap">
        <v-btn :disabled="busy" @click="visible = false">{{ $t('accounting.fecImport.close') }}</v-btn>
        <v-spacer />
        <v-btn :disabled="!files.length || tooLarge || busy" @click="submit(false)">{{ $t('accounting.fecImport.preview') }}</v-btn>
        <v-btn color="primary" variant="flat" :loading="busy" :disabled="busy || !reviewed || !confirmed || !report?.valid" @click="submit(true)">{{ $t('accounting.fecImport.apply') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script>
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'FecImport',
  props: { condoid: { type: String, required: true } },
  data: () => ({
    visible: false, busy: false, files: [], history: [], report: null, mapping: {}, periods: {},
    reviewed: false, confirmed: false, success: false
  }),
  computed: {
    tooLarge () {
      return this.files.length > 10 || this.files.some(f => f.size > 5242880) || this.files.reduce((n, f) => n + f.size, 0) > 12582912
    },
    unmapped () {
      return this.report.mapping.filter(row => !this.mapping[row.source]).length
    },
    chart () {
      const groups = {}
      for (const item of this.report.chart) {
        const group = item.code[0]
        groups[group] ||= []
        groups[group].push({ ...item, name: item.code + ' · ' + item.label })
      }
      return groups
    }
  },
  methods: {
    choices (row) {
      const items = this.chart[row.source[0]] || []
      return row.source.indexOf('/') < row.source.length - 1 ? items.filter(item => item.auxiliary) : items
    },
    money (amount) { return (amount / 100).toLocaleString(this.$i18n.locale, { style: 'currency', currency: 'EUR' }) },
    select (files) {
      this.files = files || []
      this.report = null
      this.periods = {}
      this.mapping = {}
      this.confirmed = this.reviewed = this.success = false
    },
    async open () {
      this.select([])
      this.history = []
      this.visible = true
      this.busy = true
      try {
        this.history = await CondominiumService.getFecHistory(this.condoid)
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.busy = false
      }
    },
    async submit (apply) {
      this.busy = true
      this.confirmed = this.reviewed = false
      try {
        const result = await CondominiumService.importFec(this.condoid, this.files, {
          mapping: this.mapping, periods: this.periods, preview: this.report?.preview
        }, apply)
        if (apply) {
          this.select([])
          this.success = true
          this.history = await CondominiumService.getFecHistory(this.condoid)
        } else {
          this.periods = Object.fromEntries(result.periods.map(p => [p.hash, { from: p.from, to: p.to }]))
          this.mapping = Object.fromEntries(result.mapping.map(row => [row.source, row.target]))
          this.report = result
          this.reviewed = true
        }
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.busy = false
      }
    },
    async original (item) {
      try {
        await CondominiumService.downloadOriginalFec(this.condoid, item)
      } catch (error) {
        UIService.showRestError(error)
      }
    }
  }
}
</script>

<template>
  <v-dialog v-model="shown" max-width="900" :persistent="sending" scrollable>
    <v-card>
      <v-card-title>{{ $t('import.title') }}</v-card-title>
      <v-card-text>
        <p class="mb-4">{{ $t('import.help') }}</p>
        <v-btn variant="text" prepend-icon="mdi-download" class="mb-4" @click="downloadTemplate">{{ $t('import.template') }}</v-btn>
        <v-file-input v-model="file" accept=".csv,.xlsx" :label="$t('import.file')" :disabled="sending" @update:model-value="check"></v-file-input>
        <v-expansion-panels v-if="columns" v-model="panel" class="mb-3">
          <v-expansion-panel :title="$t('import.mapping')">
            <v-expansion-panel-text>
              <p class="mb-3">{{ $t('import.required') }}</p>
              <v-row density="compact">
                <template v-for="(header, i) in columns.headers" :key="i">
                  <v-col v-if="!columns.keys.includes(i)" cols="12" sm="6">
                    <v-select v-model="columns.fields[i]" :items="fields" :label="(i + 1) + ' · ' + header" :hint="columns.sample[i]" persistent-hint density="compact" clearable :disabled="sending" @update:model-value="preview = undefined" />
                  </v-col>
                </template>
              </v-row>
              <v-btn class="mt-3" :disabled="sending || !mapped" @click="check(true)">{{ $t('import.verify') }}</v-btn>
            </v-expansion-panel-text>
          </v-expansion-panel>
        </v-expansion-panels>
        <template v-if="preview">
          <v-alert v-if="preview.used" type="error" variant="tonal" class="mb-4">{{ $t('error.codes.import_used') }}</v-alert>
          <v-alert v-if="preview.errors.length > 0" type="error" variant="tonal" class="mb-4">
            <div v-for="(error, index) in preview.errors.slice(0, 20)" :key="index">{{ $t('import.line', { line: error.line }) }} {{ $t('import.error_' + error.code) }}<template v-if="error.value"> ({{ error.value }})</template></div>
          </v-alert>
          <v-alert v-else-if="!preview.used" type="success" variant="tonal" class="mb-4">{{ $t('import.found', preview.totals) }} {{ $t('import.found_balance', { amount: formatAmount(preview.totals.balance) }) }}</v-alert>
          <template v-if="valid">
            <v-table density="compact">
              <caption>{{ $t('import.sample') }}</caption>
              <thead><tr><th v-for="i in [0, 6, 3, 13]" :key="i">{{ fields[i].title }}</th></tr></thead>
              <tbody><tr v-for="lot in preview.lots.slice(0, 5)" :key="lot.num">
                <td>{{ lot.num }}</td><td>{{ lot.owner?.lastname }} {{ lot.owner?.firstname }}</td><td>{{ lot.fraction }}</td><td>{{ formatAmount(lot.balance) }}</td>
              </tr></tbody>
            </v-table>
            <h4 class="text-title-large mt-4">{{ $t('import.balances') }}</h4>
            <p class="mb-4">{{ $t('import.balances_help') }}</p>
            <v-row density="compact">
              <v-col v-for="code in codes" :key="code" cols="12" sm="6">
                <v-text-field v-model="balances[code]" type="number" step="0.01" density="compact" :label="code + ' - ' + $t('import.balance_' + code)" suffix="€" :disabled="sending"></v-text-field>
              </v-col>
            </v-row>
            <p :class="{ 'text-red': difference !== 0 }">{{ $t('import.difference', { amount: formatAmount(difference) }) }}</p>
          </template>
        </template>
      </v-card-text>
      <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>
      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn variant="text" :disabled="sending" @click="shown = false">{{ $t('form.cancel') }}</v-btn>
        <v-btn color="primary" variant="text" :disabled="sending || !valid || difference !== 0" @click="save">{{ $t('import.run') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script>
import { formatAmount } from '@/plugins/format'
import BankService from '@/services/BankService'
import UIService from '@/services/UIService'
import { download } from '@/utils/download'

const DEBITS = ['512', '461', '409', '486']
const CREDITS = ['102', '103', '105', '12', '401', '408', '462', '487']
const TEMPLATE = [
  ['Lot', 'Type', 'Surface', 'Tantièmes', 'Occupants', 'Nom', 'Prénom', 'E-mail', 'Téléphone', 'Adresse', 'Code postal', 'Ville', 'Pays', 'Solde dû', 'Clé Ascenseur'],
  ['1', 'Appartement', '65,5', '600', '2', 'Dupont', 'Claude', 'claude@example.com', '0102030405', '1 rue de Paris', '75001', 'Paris', 'FR', '120,50', '0'],
  ['2', 'Commerce', '40', '400', '0', 'Martin', 'Camille', '', '', '2 rue de Lyon', '69001', 'Lyon', 'FR', '-30', '100']
]

/** Lots, owners and balances of a condominium which was managed elsewhere. */
export default {
  name: 'ImportDialog',
  props: {
    condoid: { type: String, required: true }
  },
  emits: ['saved'],
  data: () => ({
    shown: false,
    sending: false,
    file: null,
    columns: null,
    panel: undefined,
    preview: undefined,
    balances: {},
    codes: [...DEBITS, ...CREDITS]
  }),
  computed: {
    fields () {
      const labels = this.$t('import.fields').split('~')
      return 'num type area fraction resident firstname lastname email phone street postalcode city country balance'.split(' ').map((value, i) => ({ value, title: labels[i] }))
    },
    mapped () {
      const used = this.columns.fields.filter(Boolean)
      return used.includes('num') && used.includes('fraction') && new Set(used).size === used.length
    },
    mapping () {
      return JSON.stringify({ start: this.columns.start, fields: this.columns.fields })
    },
    valid () {
      return !!this.preview && !this.preview.used && this.preview.errors.length === 0
    },
    difference () {
      const sum = codes => codes.reduce((total, code) => total + (Number(this.balances[code]) || 0), 0)
      const difference = Math.round((sum(DEBITS) + this.preview.totals.balance - sum(CREDITS)) * 100) / 100
      return difference === 0 ? 0 : difference
    }
  },
  methods: {
    formatAmount,
    open () {
      Object.assign(this, { file: null, columns: null, preview: undefined, balances: {}, shown: true })
    },
    downloadTemplate () {
      // With its mark, a spreadsheet reads the accents
      download('import-copropriete.csv', '\ufeff' + TEMPLATE.map(line => line.join(';')).join('\r\n') + '\r\n', 'text/csv;charset=utf-8')
    },
    async run (action) {
      this.sending = true
      try {
        await action()
      } catch (error) {
        UIService.showRestError(error)
      }
      this.sending = false
    },
    check (remap) {
      if (remap !== true) {
        this.columns = null
        this.balances = {}
      }
      this.preview = undefined
      if (this.file) {
        this.run(async () => {
          const result = await BankService.upload(this.condoid, '/import/preview', this.file, { suggest: '1', ...(this.columns && { mapping: this.mapping }) })
          this.columns = result.columns
          this.panel = result.incomplete || result.errors.length ? 0 : undefined
          if (!result.incomplete) this.preview = result
        })
      }
    },
    save () {
      const balances = Object.fromEntries(Object.entries(this.balances).filter(([, value]) => Number(value)).map(([code, value]) => [code, Number(value)]))
      this.run(async () => {
        await BankService.upload(this.condoid, '/import', this.file, { balances: JSON.stringify(balances), mapping: this.mapping })
        this.shown = false
        this.$emit('saved')
      })
    }
  }
}
</script>

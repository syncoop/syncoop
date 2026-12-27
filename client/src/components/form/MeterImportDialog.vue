<template>
  <v-dialog v-model="shown" max-width="900" :persistent="sending" scrollable>
    <v-card>
      <v-card-title>{{ $t('meter.import') }}</v-card-title>
      <v-card-text>
        <p class="mb-4">{{ $t('meter.import_help') }}</p>
        <v-btn variant="text" prepend-icon="mdi-download" class="mb-4" @click="downloadTemplate">{{ $t('meter.import_template') }}</v-btn>
        <v-file-input v-model="file" accept=".csv,.xlsx" :label="$t('import.file')" :disabled="sending" @update:model-value="start"></v-file-input>
        <v-row v-if="asked.date || asked.type">
          <v-col v-if="asked.date" cols="12" sm="6"><DateField v-model="date" :label="$t('meter.import_date')" :disabled="sending" clearable @update:model-value="check" /></v-col>
          <v-col v-if="asked.type" cols="12" sm="6"><v-select v-model="type" :items="types" item-title="label" item-value="value" :label="$t('meter.import_type')" :disabled="sending" clearable @update:model-value="check"></v-select></v-col>
        </v-row>
        <template v-if="preview">
          <v-alert :type="preview.count > 0 ? 'success' : 'warning'" variant="tonal" density="compact" class="mb-4">{{ $t('meter.import_found', { count: preview.count, meters: preview.meters }) }}<template v-if="hasErrors"> {{ $t('meter.import_left') }}</template></v-alert>
          <v-table density="compact">
            <thead><tr><th>{{ $t('meter.number') }}</th><th>{{ $t('meter.where') }}</th><th>{{ $t('sci.date') }}</th><th class="text-right">{{ $t('meter.import_value') }}</th></tr></thead>
            <tbody>
              <tr v-for="item in shownLines" :key="item.line" :class="{ 'text-error': item.error }">
                <td>{{ item.number }} <v-chip v-if="item.new && !item.error" size="x-small">{{ $t('meter.import_new') }}</v-chip><div v-if="item.type" class="text-medium-emphasis">{{ $t('meter.types.' + item.type) }}</div></td>
                <td>{{ item.lot || (item.target ? getPlace(item.target) : (item.type ? $t('meter.main') : '')) }}</td>
                <td>{{ item.date ? $date(item.date) : '' }}<div v-if="item.replaced && !item.error" class="text-medium-emphasis">{{ $t('meter.import_replaced') }}</div></td>
                <td class="text-right">{{ item.value?.toLocaleString($i18n.locale) }} {{ item.unit }}<div v-if="item.error">{{ $t('meter.import_errors.' + item.error) }}</div></td>
              </tr>
            </tbody>
          </v-table>
        </template>
      </v-card-text>
      <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>
      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn variant="text" :disabled="sending" @click="shown = false">{{ $t('form.cancel') }}</v-btn>
        <v-btn color="primary" variant="text" :disabled="sending || !preview?.count" @click="save">{{ $t('meter.import_run') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script>
import BankService from '@/services/BankService'
import UIService from '@/services/UIService'
import { download } from '@/utils/download'

const SHOWN = 300
const TEMPLATE = [
  ['Numéro', 'Type', 'Lot', 'Emplacement', 'Date ancien index', 'Ancien index', 'Date', 'Index', 'Estimé'],
  ['A1001', 'Eau froide', '1', 'Cuisine', '31/12/2025', '120,5', '31/12/2026', '168,2', ''],
  ['A1002', 'Eau chaude', '2', 'Salle de bain', '31/12/2025', '45', '31/12/2026', '61,75', 'oui']
]

/** Readings of the company which reads the meters: they are shown before they are saved. */
export default {
  name: 'MeterImportDialog',
  props: {
    condoid: { type: String, required: true },
    types: { type: Array, required: true },
    getPlace: { type: Function, required: true }
  },
  emits: ['saved'],
  data: () => ({
    shown: false,
    sending: false,
    file: null,
    date: undefined,
    type: undefined,
    asked: { date: false, type: false },
    preview: undefined
  }),
  computed: {
    hasErrors () {
      return this.preview.lines.some(({ error }) => error)
    },
    /** The errors first. */
    shownLines () {
      const { lines } = this.preview
      return [...lines.filter(({ error }) => error), ...lines.filter(({ error }) => !error)].slice(0, SHOWN)
    }
  },
  methods: {
    open () {
      Object.assign(this, { file: null, preview: undefined, date: undefined, type: undefined, asked: { date: false, type: false }, shown: true })
    },
    downloadTemplate () {
      // With its mark, a spreadsheet reads the accents
      download('import-compteurs.csv', '\ufeff' + TEMPLATE.map(line => line.join(';')).join('\r\n') + '\r\n', 'text/csv;charset=utf-8')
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
    upload (path) {
      return BankService.upload(this.condoid, path, this.file, { ...(this.date && { date: this.date }), ...(this.type && { type: this.type }) })
    },
    start () {
      this.asked = { date: false, type: false }
      this.check()
    },
    check () {
      this.preview = undefined
      if (this.file) {
        this.run(async () => {
          this.preview = await this.upload('/meters/import/preview')
          const { date, type } = this.preview.missing
          // They stay there once they are filled in
          this.asked = { date: this.asked.date || date, type: this.asked.type || type }
        })
      }
    },
    save () {
      this.run(async () => {
        const result = await this.upload('/meters/import')
        this.shown = false
        this.$emit('saved', result)
      })
    }
  }
}
</script>

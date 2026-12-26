<template>
  <div>
    <h3 class="text-headline-large mb-5">{{ $t('sci.operations') }}</h3>
    <v-card>
      <div class="d-flex flex-wrap ga-4 pa-4 align-center">
        <v-select v-model="year" :items="years" :label="$t('sci.year')" density="compact" hide-details max-width="140" @update:model-value="refresh"></v-select>
        <v-select v-model="state" :items="states" item-title="label" item-value="value" :label="$t('sci.state')" density="compact" hide-details max-width="220" @update:model-value="refresh"></v-select>
        <v-spacer></v-spacer>
        <v-btn v-if="canWrite && due.length > 1" variant="text" @click="confirmAll">{{ $t('sci.confirm_all', { count: due.length }) }}</v-btn>
        <v-btn v-if="canWrite" variant="text" @click="attach">{{ $t('sci.document_add') }}</v-btn>
        <v-btn v-if="canWrite" variant="tonal" color="primary" @click="readInvoice">{{ $t('invoice.from') }}</v-btn>
        <v-btn v-if="canWrite" color="primary" @click="edit()">{{ $t('form.add') }}</v-btn>
      </div>
      <v-table density="compact" v-if="operations.length > 0">
        <thead><tr><th>{{ $t('sci.date') }}</th><th>{{ $t('sci.label') }}</th><th>{{ $t('sci.property') }}</th><th class="text-right">{{ $t('sci.amount') }}</th><th></th></tr></thead>
        <tbody>
          <tr v-for="operation in operations" :key="operation._id">
            <td>{{ formatDay(operation.date) }}</td>
            <td>{{ operation.label }}<div class="text-medium-emphasis">{{ $t('sci.category.' + operation.category) }}<template v-if="operation.vat"> - {{ $t('sci.vat.included') }}: <MoneyValue :value="operation.vat" nomark /></template><template v-if="operation.recoverable"> - {{ $t('sci.recoverable') }}: <MoneyValue :value="operation.recoverable" nomark /></template></div></td>
            <td>{{ getTarget(operation) }}</td>
            <td class="text-right text-no-wrap"><MoneyValue :value="operation.amount * getSign(operation)" colored /></td>
            <td class="text-right text-no-wrap">
              <v-chip v-if="operation.state === 'draft'" size="small" color="warning" class="mr-2">{{ $t('sci.draft') }}</v-chip>
              <v-btn v-if="operation.document" icon="mdi-paperclip" size="small" variant="text" :title="$t('sci.document')" @click="$router.push('/condominium/' + condoid + '/document/' + operation.document)"></v-btn>
              <template v-if="canWrite && !operation.opening && !operation.online">
                <v-btn v-if="operation.state === 'draft'" icon="mdi-check" size="small" variant="text" color="success" :title="$t('sci.confirm')" :disabled="sending || operation.date.slice(0, 10) > today" @click="run(() => confirm(operation))"></v-btn>
                <v-btn icon="mdi-pencil" size="small" variant="text" :title="$t('form.edit')" @click="edit(operation)"></v-btn>
                <v-btn icon="mdi-delete" size="small" variant="text" :title="$t('form.remove')" @click="askRemoval(operation.label, '/operation/' + operation._id)"></v-btn>
              </template>
            </td>
          </tr>
        </tbody>
      </v-table>
      <v-card-text v-else-if="loaded">{{ $t('sci.operations_empty') }}</v-card-text>
    </v-card>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import SCIService from '@/services/SCIService'
import InvoiceService from '@/services/InvoiceService'
import CondominiumService from '@/services/CondominiumService'
import { INVOICE_FILES, describeReading, getInvoiceLabel, getInvoiceSource, getReaderHelp } from '@/utils/invoice'
import { getOperationFields, getOperationValues } from '@/utils/operation'
import sci, { getToday, isVatLiable } from '@/utils/sci'

export default {
  name: 'SCIOperations',
  mixins: [sci],
  components: {
    FormDialog,
    MoneyValue
  },
  data: () => ({
    operations: [],
    categories: [],
    properties: [],
    associates: [],
    leases: [],
    loans: [],
    keys: [],
    documents: [],
    year: new Date().getFullYear(),
    state: 'all',
    today: getToday(),
    loaded: false
  }),
  computed: {
    lists () {
      const { categories, properties, associates, leases, loans, keys, documents } = this
      return { categories, properties, associates, leases, loans, keys, documents, vat: isVatLiable(this.condoStore.properties.company) }
    },
    years () {
      const year = new Date().getFullYear()
      return Array.from({ length: 6 }, (_, index) => year + 1 - index)
    },
    states () {
      return ['all', 'draft', 'confirmed'].map(value => ({ value, label: this.$t('sci.state_' + value) }))
    },
    due () {
      return this.operations.filter(({ state, date }) => state === 'draft' && date.slice(0, 10) <= this.today)
    }
  },
  mounted: async function () {
    try {
      const [categories, properties, associates, leases, loans, keys] = await Promise.all([
        ...['/categories', '/properties', '/associates', '/leases', '/loans'].map(path => this.get(path)), SCIService.getShareKeys(this.condoid)
      ])
      if (this.canWrite) {
        this.documents = (await CondominiumService.getDocuments(this.condoid)).map(({ _id, name }) => ({ value: _id, label: name })).reverse()
      }
      Object.assign(this, { categories, properties, associates, leases, loans, keys })
    } catch (error) {
      this.showError(error)
    }
    this.refresh()
  },
  methods: {
    async refresh () {
      try {
        this.operations = await this.get('/operations', { year: this.year, state: this.state })
        this.loaded = true
      } catch (error) {
        this.showError(error)
      }
    },
    getSign ({ category }) {
      return this.categories.find(({ key }) => key === category)?.sign || 1
    },
    getTarget ({ property, key }) {
      return this.properties.find(({ _id }) => _id === property)?.label || this.keys.find(({ _id }) => _id === key)?.label
    },
    confirm ({ _id }) {
      return SCIService.put(this.condoid, '/operation/' + _id + '/confirm')
    },
    confirmAll () {
      this.openForm({
        title: this.$t('sci.confirm'),
        text: this.$t('sci.confirm_all_help', { count: this.due.length }),
        confirm: true,
        save: async () => {
          for (const operation of [...this.due]) {
            await this.confirm(operation)
          }
        }
      })
    },
    isExpense (category) {
      return this.lists.categories?.find(({ key }) => key === category)?.sign < 0
    },
    /** An invoice, chosen afterwards in the operation. It is only for the managers. */
    attach () {
      this.openForm({
        title: this.$t('sci.document_add'),
        fields: [{ key: 'file', label: this.$t('docs.file'), type: 'file', accept: INVOICE_FILES, required: true }, { key: 'name', label: this.$t('docs.name') }],
        save: async ({ file, name }) => {
          await this.keepFile(file, name)
        }
      })
    },
    async keepFile (file, name) {
      const { _id, name: label } = await InvoiceService.save(this.condoid, file, name)
      this.documents = [{ value: _id, label }, ...this.documents]
      return _id
    },
    /** What is read fills an operation, which is saved with its file once it is checked. */
    async readInvoice () {
      let external
      try {
        external = (await InvoiceService.getSettings(this.condoid)).external
      } catch (error) {
        return this.showError(error)
      }
      this.openForm({
        title: this.$t('invoice.from'),
        text: getReaderHelp(this.$t, external),
        fields: [{ key: 'file', label: this.$t('invoice.file'), type: 'file', accept: INVOICE_FILES, required: true }, ...(external ? [{ key: 'local', label: this.$t('invoice.local'), type: 'checkbox' }] : [])],
        save: async ({ file, local }) => ({ file, reading: await InvoiceService.read(this.condoid, file, !!local) }),
        saved: ({ file, reading }) => {
          const { fields, category } = reading
          const { warnings, texts } = describeReading(this.$t, reading)
          this.edit(undefined, {
            file,
            invoice: getInvoiceSource(fields),
            text: [...warnings.map(text => '⚠ ' + text), ...texts, this.$t('invoice.draft')].join('\n'),
            values: { category, label: getInvoiceLabel(fields), date: (fields.duedate || fields.date || this.today).slice(0, 10), ...(!fields.credit && { amount: fields.total, vat: fields.vat || undefined }) }
          })
        }
      })
    },
    edit (operation = undefined, { file, invoice, text, values: read } = {}) {
      let document
      this.openForm({
        title: this.$t('sci.operation'),
        text,
        fields: values => getOperationFields(this.$t, this.lists, values),
        values: operation || read || { date: this.today },
        invoice: operation || read ? undefined : { condoid: this.condoid, get: ({ category, date, amount }) => ({ date, total: this.isExpense(category) ? amount : 0 }) },
        save: async values => {
          const body = getOperationValues(this.$t, this.lists, values)
          if (file) {
            // Only sent once, even when the operation is refused
            document ??= await this.keepFile(file, values.label)
            Object.assign(body, { document, invoice, state: 'draft' })
          }
          return operation ? SCIService.put(this.condoid, '/operation/' + operation._id, body) : SCIService.post(this.condoid, '/operation', body)
        }
      })
    }
  }
}
</script>

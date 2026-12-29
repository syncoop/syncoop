<template>
  <div>
    <h3 class="text-headline-large mb-5">{{ $t('sci.operations') }}</h3>
    <v-card>
      <div class="d-flex flex-wrap ga-4 pa-4 align-center">
        <v-select v-model="year" :items="years" item-title="label" item-value="value" :label="$t('sci.year')" density="compact" hide-details min-width="200" max-width="200" @update:model-value="refresh"></v-select>
        <v-select v-model="state" :items="states" item-title="label" item-value="value" :label="$t('sci.state')" density="compact" hide-details max-width="220" @update:model-value="refresh"></v-select>
        <v-spacer></v-spacer>
        <v-btn v-if="canWrite && due.length > 1" variant="text" @click="confirmAll">{{ $t('sci.confirm_all', { count: due.length }) }}</v-btn>
        <v-btn v-if="canWrite" variant="text" @click="attach">{{ $t('sci.document_add') }}</v-btn>
        <v-btn v-if="canWrite" variant="tonal" color="primary" @click="readInvoice">{{ $t('invoice.from') }}</v-btn>
        <v-btn v-if="canWrite" color="primary" @click="edit()">{{ $t('form.add') }}</v-btn>
      </div>
      <div v-if="calls.length || callsOnly" class="px-4 pb-2 d-flex align-center flex-wrap ga-2">
        <v-btn :variant="callsOnly ? 'flat' : 'tonal'" :aria-pressed="callsOnly" color="primary" :prepend-icon="callsOnly ? 'mdi-filter-remove' : 'mdi-filter'" @click="callsOnly = !callsOnly">{{ $t('sci.pendingCalls') }} ({{ calls.length }})</v-btn>
        <MoneyValue :value="calls.reduce((sum, item) => sum + item.amount, 0)" nomark />
        <p v-if="callsOnly" class="text-body-small">{{ $t('sci.checkCalls') }}</p>
      </div>
      <ListFilter v-model="shown" :items="callsOnly ? calls : operations" :texts="getTexts" :selects="selects" />
      <v-data-table v-if="operations.length > 0" density="compact" :headers="headers" :items="shown" item-value="_id" :items-per-page="25" :no-data-text="$t('form.nodata')">
        <template v-slot:item.date="{ item }">{{ formatDay(item.date) }}</template>
        <template v-slot:item.label="{ item }">
          {{ item.label }}<div class="text-medium-emphasis">{{ $t('sci.category.' + item.category) }}<template v-if="item.vat"> - {{ $t('sci.vat.included') }}: <MoneyValue :value="item.vat" nomark /></template><template v-if="item.recoverable"> - {{ $t('sci.recoverable') }}: <MoneyValue :value="item.recoverable" nomark /></template><template v-if="item.paidby"> - {{ $t('sci.paidby') }} {{ getPerson(item.paidby) }}</template><template v-else-if="item.associate"> - {{ getPerson(item.associate) }}</template></div>
        </template>
        <template v-slot:item.target="{ item }">{{ getTarget(item) }}</template>
        <template v-slot:item.amount="{ item }"><span class="text-no-wrap"><MoneyValue :value="item.amount * getSign(item)" colored /></span></template>
        <template v-slot:item.actions="{ item }">
          <div class="text-no-wrap">
            <v-chip v-if="item.state === 'draft'" size="small" color="warning" class="mr-2">{{ $t('sci.draft') }}</v-chip>
            <v-btn v-if="item.document" icon="mdi-paperclip" size="small" variant="text" :title="$t('sci.document')" @click="$router.push('/condominium/' + condoid + '/document/' + item.document)"></v-btn>
            <template v-if="canWrite && !item.opening && !item.online">
              <v-btn v-if="item.state === 'draft'" icon="mdi-check" size="small" variant="text" color="success" :title="$t('sci.confirm')" :disabled="sending || item.date.slice(0, 10) > today" @click="run(() => confirm(item))"></v-btn>
              <v-btn icon="mdi-pencil" size="small" variant="text" :title="$t('form.edit')" @click="edit(item)"></v-btn>
              <v-btn icon="mdi-delete" size="small" variant="text" :title="$t('form.remove')" @click="askRemoval(item.label, '/operation/' + item._id)"></v-btn>
            </template>
          </div>
        </template>
      </v-data-table>
      <v-card-text v-else-if="loaded">{{ $t('sci.operations_empty') }}</v-card-text>
    </v-card>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import { demo } from '@/demo'
import FormDialog from '@/components/FormDialog.vue'
import ListFilter from '@/components/ListFilter.vue'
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
    ListFilter,
    MoneyValue
  },
  data: () => ({
    callsOnly: false,
    operations: [],
    shown: [],
    categories: [],
    properties: [],
    associates: [],
    leases: [],
    loans: [],
    keys: [],
    documents: [],
    year: demo.year ?? new Date().getFullYear(),
    state: 'all',
    today: getToday(),
    loaded: false
  }),
  computed: {
    calls () {
      return this.operations.filter(op => op.state === 'draft' && op.source?.startsWith('call:'))
    },
    lists () {
      const { categories, properties, associates, leases, loans, keys, documents } = this
      return { categories, properties, associates, leases, loans, keys, documents, personal: true, vat: isVatLiable(this.condoStore.properties.company) }
    },
    years () {
      if (demo.year) return [{ value: demo.year, label: String(demo.year) }]
      const year = new Date().getFullYear()
      return [...Array.from({ length: 6 }, (_, index) => year + 1 - index).map(value => ({ value, label: String(value) })), { value: 'all', label: this.$t('sci.year_all') }]
    },
    states () {
      return ['all', 'draft', 'confirmed'].map(value => ({ value, label: this.$t('sci.state_' + value) }))
    },
    headers () {
      return [
        { title: this.$t('sci.date'), key: 'date' }, { title: this.$t('sci.label'), key: 'label' }, { title: this.$t('sci.property'), key: 'target', sortable: false },
        { title: this.$t('sci.amount'), key: 'amount', align: 'end', sortRaw: (a, b) => a.amount * this.getSign(a) - b.amount * this.getSign(b) }, { title: '', key: 'actions', sortable: false, align: 'end' }
      ]
    },
    selects () {
      const used = [...new Set(this.operations.map(({ category }) => category))]
      const targets = new Set(this.operations.map(({ property }) => property))
      const properties = this.properties.filter(({ _id }) => targets.has(_id))
      return [
        { key: 'category', label: this.$t('docs.category'), items: used.map(value => ({ value, label: this.$t('sci.category.' + value) })).sort((a, b) => a.label.localeCompare(b.label)), test: ({ category }, value) => category === value },
        ...(properties.length > 1 ? [{ key: 'property', label: this.$t('sci.property'), items: properties.map(({ _id, label }) => ({ value: _id, label })), test: ({ property }, value) => property === value }] : [])
      ]
    },
    /** Only the ones which are shown: the button confirms what is seen. */
    due () {
      return this.shown.filter(({ state, date }) => state === 'draft' && date.slice(0, 10) <= this.today)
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
    getTexts (operation) {
      return [operation.label, this.$t('sci.category.' + operation.category), this.getTarget(operation), operation.amount, operation.invoice?.number, operation.invoice?.supplier]
    },
    getSign ({ category }) {
      return this.categories.find(({ key }) => key === category)?.sign || 1
    },
    getPerson (person) {
      return this.associates.find(({ _id }) => _id === person)?.name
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

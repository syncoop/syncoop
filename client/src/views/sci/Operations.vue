<template>
  <div>
    <h3 class="text-display-small mb-5">{{ $t('sci.operations') }}</h3>
    <v-card>
      <div class="d-flex flex-wrap ga-4 pa-4 align-center">
        <v-select v-model="year" :items="years" :label="$t('sci.year')" density="compact" hide-details max-width="140" @update:model-value="refresh"></v-select>
        <v-select v-model="state" :items="states" item-title="label" item-value="value" :label="$t('sci.state')" density="compact" hide-details max-width="220" @update:model-value="refresh"></v-select>
        <v-spacer></v-spacer>
        <v-btn v-if="canWrite && due.length > 1" variant="text" @click="confirmAll">{{ $t('sci.confirm_all', { count: due.length }) }}</v-btn>
        <v-btn v-if="canWrite" color="primary" @click="edit()">{{ $t('form.add') }}</v-btn>
      </div>
      <v-table density="compact" v-if="operations.length > 0">
        <thead><tr><th>{{ $t('sci.date') }}</th><th>{{ $t('sci.label') }}</th><th>{{ $t('sci.property') }}</th><th class="text-right">{{ $t('sci.amount') }}</th><th></th></tr></thead>
        <tbody>
          <tr v-for="operation in operations" :key="operation._id">
            <td>{{ formatDay(operation.date) }}</td>
            <td>{{ operation.label }}<div class="text-medium-emphasis">{{ $t('sci.category.' + operation.category) }}<template v-if="operation.recoverable"> - {{ $t('sci.recoverable') }}: <MoneyValue :value="operation.recoverable" nomark /></template></div></td>
            <td>{{ getTarget(operation) }}</td>
            <td class="text-right text-no-wrap"><MoneyValue :value="operation.amount * getSign(operation)" colored /></td>
            <td class="text-right text-no-wrap">
              <v-chip v-if="operation.state === 'draft'" size="small" color="warning" class="mr-2">{{ $t('sci.draft') }}</v-chip>
              <template v-if="canWrite">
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
import sci, { getToday } from '@/utils/sci'

const FIELDS = ['date', 'category', 'label', 'amount', 'property', 'key', 'lease', 'associate', 'loan', 'recoverable', 'interest', 'insurance', 'land', 'note']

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
    year: new Date().getFullYear(),
    state: 'all',
    today: getToday(),
    loaded: false
  }),
  computed: {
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
    getFields ({ category, key }) {
      const { needs, recoverable } = this.categories.find(item => item.key === category) || {}
      const toItems = list => list.map(({ _id, label, name, tenants }) => ({ value: _id, label: label || name || this.getTenantName(tenants) }))
      const taxes = ['management', 'insurance', 'repairs', 'utilities', 'property_tax', 'condo_provisions', 'other_income', 'bank_fees', 'acquisition_fees', 'other_expense']
      return [
        { key: 'category', label: this.$t('sci.category.title'), type: 'select', required: true, items: this.categories.map(item => ({ value: item.key, label: (item.sign > 0 ? '+ ' : '− ') + this.$t('sci.category.' + item.key) })) },
        { key: 'date', label: this.$t('sci.date'), type: 'date', required: true },
        { key: 'label', label: this.$t('sci.label'), required: true },
        { key: 'amount', label: this.$t('sci.amount'), type: 'money', required: true },
        ...(needs ? [{ key: needs, label: this.$t('sci.' + needs), type: 'select', required: true, items: toItems({ lease: this.leases, associate: this.associates, loan: this.loans, property: this.properties }[needs]) }] : []),
        ...(taxes.includes(category) && !key ? [{ key: 'property', label: this.$t('sci.property'), type: 'select', items: toItems(this.properties), hint: this.$t('sci.property_help') }] : []),
        ...(taxes.includes(category) && this.keys.length > 0 ? [{ key: 'key', label: this.$t('sharekey.title'), type: 'select', items: toItems(this.keys) }] : []),
        ...(recoverable ? [{ key: 'recoverable', label: this.$t('sci.recoverable'), type: 'money', hint: this.$t('sci.recoverable_help') }] : []),
        ...(category === 'loan_payment' ? [{ key: 'interest', label: this.$t('sci.interest'), type: 'money' }, { key: 'insurance', label: this.$t('sci.schedule_insurance'), type: 'money' }] : []),
        ...(category === 'purchase' ? [{ key: 'land', label: this.$t('sci.land'), type: 'money', hint: this.$t('sci.land_help') }] : []),
        { key: 'note', label: this.$t('sci.note'), type: 'textarea' }
      ]
    },
    edit (operation = undefined) {
      this.openForm({
        title: this.$t('sci.operation'),
        fields: values => this.getFields(values),
        values: operation || { date: this.today },
        save: values => {
          // What the category does not use anymore is removed
          const used = this.getFields(values).map(({ key }) => key)
          const body = Object.fromEntries(FIELDS.map(key => [key, used.includes(key) ? values[key] ?? null : null]))
          return operation ? SCIService.put(this.condoid, '/operation/' + operation._id, body) : SCIService.post(this.condoid, '/operation', body)
        }
      })
    }
  }
}
</script>

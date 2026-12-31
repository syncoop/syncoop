<template>
  <div class="w-100">
    <h3 class="text-headline-large mb-5">{{ $t('supplier.title') }}</h3>
    <v-card class="mb-6">
      <v-card-title class="d-flex flex-wrap align-center">{{ $t('supplier.list') }}<v-spacer></v-spacer><v-btn v-if="canWrite" color="primary" size="small" prepend-icon="mdi-plus" @click="edit()">{{ $t('supplier.add') }}</v-btn></v-card-title>
      <v-card-text v-if="canWrite && proposals.length > 0">
        {{ $t('supplier.proposals') }}
        <v-chip v-for="item in proposals" :key="item.siren || item.name" class="ma-1" prepend-icon="mdi-plus" :disabled="sending" @click="run(() => call('post', '/suppliers', item))">{{ item.name }}</v-chip>
      </v-card-text>
      <v-table v-if="suppliers.length > 0" density="compact">
        <thead><tr><th>{{ $t('supplier.name') }}</th><th>{{ $t('supplier.contact') }}</th><th>{{ $t('supplier.insurance') }}</th><th class="text-right">{{ $t('supplier.spent') }}</th><th></th></tr></thead>
        <tbody>
          <tr v-for="item in suppliers" :key="item._id">
            <td>{{ item.name }}<div class="text-medium-emphasis">{{ item.activity }}</div></td>
            <td>{{ item.contact }}<div v-if="item.phone"><a :href="'tel:' + item.phone">{{ item.phone }}</a></div><div v-if="item.email"><a :href="'mailto:' + item.email">{{ item.email }}</a></div></td>
            <td><template v-if="item.insurance?.until"><span :class="{ 'text-red': isPast(item.insurance.until) }">{{ $t('supplier.until', { date: formatDay(item.insurance.until) }) }}</span></template></td>
            <td class="text-right"><MoneyValue :value="item.spent" nomark /></td>
            <td class="text-right text-no-wrap">
              <template v-if="canWrite">
                <v-btn icon="mdi-pencil" size="small" variant="text" :title="$t('form.edit')" @click="edit(item)"></v-btn>
                <v-btn icon="mdi-delete" size="small" variant="text" :title="$t('form.remove')" @click="askDelete(item.name, '/suppliers/' + item._id)"></v-btn>
              </template>
            </td>
          </tr>
        </tbody>
      </v-table>
      <v-card-text v-else-if="loaded">{{ $t('supplier.empty') }}</v-card-text>
    </v-card>
    <v-card>
      <v-card-title class="d-flex flex-wrap align-center">{{ $t('contract.title') }}<v-spacer></v-spacer><v-btn v-if="canWrite" color="primary" size="small" prepend-icon="mdi-plus" @click="editContract()">{{ $t('contract.add') }}</v-btn></v-card-title>
      <v-table v-if="contracts.length > 0" density="compact">
        <thead><tr><th>{{ $t('manage.label') }}</th><th>{{ $t('supplier.one') }}</th><th class="text-right">{{ $t('contract.amount') }}</th><th>{{ $t('contract.end') }}</th><th></th></tr></thead>
        <tbody>
          <tr v-for="item in contracts" :key="item._id" :class="{ 'text-medium-emphasis': item.over }">
            <td>{{ item.label }}<div class="text-medium-emphasis">{{ [$t('contract.types.' + item.type), item.reference].filter(Boolean).join(' - ') }}</div></td>
            <td>{{ getName(item.supplier) }}</td>
            <td class="text-right"><MoneyValue v-if="item.amount !== undefined" :value="item.amount" nomark /></td>
            <td>
              {{ item.over ? $t('contract.over', { date: formatDay(item.end) }) : formatDay(item.end) }}
              <div v-if="item.cancelbefore" :class="{ 'text-red': isPast(item.cancelbefore, 60) }">{{ $t('contract.cancelbefore', { date: formatDay(item.cancelbefore) }) }}</div>
            </td>
            <td class="text-right text-no-wrap">
              <v-btn v-if="item.document" icon="mdi-file-document" size="small" variant="text" :title="$t('contract.document')" @click="$router.push(link + 'document/' + item.document)"></v-btn>
              <template v-if="canWrite">
                <v-btn icon="mdi-pencil" size="small" variant="text" :title="$t('form.edit')" @click="editContract(item)"></v-btn>
                <v-btn icon="mdi-delete" size="small" variant="text" :title="$t('form.remove')" @click="askDelete(item.label, '/contracts/' + item._id)"></v-btn>
              </template>
            </td>
          </tr>
        </tbody>
      </v-table>
      <v-card-text v-else-if="loaded">{{ $t('contract.empty') }}</v-card-text>
    </v-card>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import CondominiumService from '@/services/CondominiumService'
import management from '@/utils/management'
import { getToday } from '@/utils/sci'

export default {
  name: 'Suppliers',
  mixins: [management],
  components: {
    FormDialog,
    MoneyValue
  },
  data: () => ({
    suppliers: [],
    contracts: [],
    proposals: [],
    documents: [],
    loaded: false
  }),
  mounted: function () {
    this.refresh()
  },
  methods: {
    async refresh () {
      try {
        const [data, documents] = await Promise.all([this.call('get', '/suppliers'), CondominiumService.getDocuments(this.condoid)])
        Object.assign(this, data, { documents, loaded: true })
      } catch (error) {
        this.showError(error)
      }
    },
    isPast (date, days = 0) {
      return new Date(date).getTime() < Date.now() + days * 86400000
    },
    getName (supplier) {
      return this.suppliers.find(({ _id }) => _id === supplier)?.name
    },
    edit (item = undefined) {
      const field = (key, options = {}) => ({ key, label: this.$t('supplier.' + key.replace('.', '_')), ...options })
      this.editForm({
        title: this.$t(item ? 'form.edit' : 'supplier.add'), item, path: '/suppliers',
        fields: [
          field('name', { required: true }), field('activity'), field('siren'), field('contact'), field('phone'), field('email'), field('address', { type: 'address' }), field('iban'),
          { key: 'bic', label: 'BIC' },
          { key: 'title', type: 'title', label: this.$t('supplier.insurance') }, field('insurance.company'), field('insurance.number'), field('insurance.until', { type: 'date', hint: this.$t('supplier.insurance_help') }), field('note', { type: 'textarea' })
        ]
      })
    },
    editContract (item = undefined) {
      const field = (key, options = {}) => ({ key, label: this.$t('contract.' + key), ...options })
      const documents = this.documents.filter(({ category, _id }) => category === 'contracts' || _id === item?.document).map(({ _id, name }) => ({ value: _id, label: name }))
      this.editForm({
        title: this.$t(item ? 'form.edit' : 'contract.add'), item, path: '/contracts',
        fields: [
          { key: 'label', label: this.$t('manage.label'), required: true }, field('type', { type: 'select', items: this.getItems(['maintenance', 'insurance', 'energy', 'management', 'other'], 'contract.types.'), required: true }),
          { key: 'supplier', label: this.$t('supplier.one'), type: 'select', items: this.suppliers.map(({ _id, name }) => ({ value: _id, label: name })) }, field('reference'), field('amount', { type: 'money' }),
          field('startdate', { type: 'date', required: true }), field('enddate', { type: 'date', hint: this.$t('contract.enddate_help') }), field('renewal', { type: 'number', step: 1, hint: this.$t('contract.renewal_help') }),
          field('notice', { type: 'number', step: 1 }), field('ended', { type: 'date' }), field('document', { type: 'select', items: documents, hint: this.$t('contract.document_help') }), { key: 'note', label: this.$t('supplier.note'), type: 'textarea' }
        ],
        values: { type: 'maintenance', startdate: getToday(), renewal: 12, notice: 3 }
      })
    }
  }
}
</script>

<template>
  <div class="w-100">
    <h3 class="text-display-small mb-5">{{ $t('logbook.title') }}</h3>
    <p class="mb-4">{{ $t(condoStore.isSCI ? 'logbook.help_sci' : 'logbook.help') }}</p>
    <div v-if="canWrite" class="d-flex flex-wrap ga-3 mb-6">
      <v-btn color="primary" prepend-icon="mdi-plus" @click="edit()">{{ $t('logbook.add') }}</v-btn>
      <v-btn variant="tonal" prepend-icon="mdi-file-document-plus" :loading="sending" @click="createDocument">{{ $t('logbook.create') }}</v-btn>
    </div>
    <v-card v-for="type in types" :key="type" class="mb-6">
      <v-card-title>{{ $t('logbook.sections.' + type) }}</v-card-title>
      <v-table v-if="getEntries(type).length > 0" density="compact">
        <tbody>
          <tr v-for="item in getEntries(type)" :key="item._id">
            <td class="text-no-wrap">{{ formatDay(item.date) }}</td>
            <td>
              {{ item.title }}
              <div class="text-medium-emphasis">{{ [getPlace(item.target), item.company, item.reference].filter(Boolean).join(' - ') }}</div>
              <div v-if="item.note" class="text-pre-line">{{ item.note }}</div>
            </td>
            <td><span v-if="item.until" :class="{ 'text-red': new Date(item.until) < new Date() }">{{ $t('supplier.until', { date: formatDay(item.until) }) }}</span></td>
            <td class="text-right"><MoneyValue v-if="item.cost !== undefined" :value="item.cost" nomark /></td>
            <td class="text-right text-no-wrap">
              <v-btn v-if="item.document" icon="mdi-file-document" size="small" variant="text" :title="$t('contract.document')" @click="$router.push(link + 'document/' + item.document)"></v-btn>
              <template v-if="canWrite">
                <v-btn v-if="type === 'planned'" icon="mdi-check" size="small" variant="text" :title="$t('logbook.complete')" @click="complete(item)"></v-btn>
                <v-btn icon="mdi-pencil" size="small" variant="text" :title="$t('form.edit')" @click="edit(item)"></v-btn>
                <v-btn icon="mdi-delete" size="small" variant="text" :title="$t('form.remove')" @click="askDelete(item.title, '/logbook/' + item._id)"></v-btn>
              </template>
            </td>
          </tr>
        </tbody>
      </v-table>
      <v-card-text v-else-if="loaded">{{ $t('logbook.empty') }}</v-card-text>
    </v-card>
    <v-card>
      <v-card-title>{{ $t('logbook.contracts') }}</v-card-title>
      <v-table v-if="contracts.length > 0" density="compact">
        <tbody>
          <tr v-for="item in contracts" :key="item._id"><td>{{ item.label }}<div class="text-medium-emphasis">{{ $t('contract.types.' + item.type) }}</div></td><td>{{ item.company }}</td><td>{{ item.reference }}</td><td>{{ item.end ? $t('supplier.until', { date: formatDay(item.end) }) : '' }}</td></tr>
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
  name: 'Logbook',
  mixins: [management],
  components: {
    FormDialog,
    MoneyValue
  },
  data: () => ({
    types: ['maintenance', 'works', 'diagnostic', 'insurance', 'planned'],
    entries: [],
    contracts: [],
    loaded: false
  }),
  mounted: function () {
    this.refresh()
  },
  methods: {
    async refresh () {
      try {
        const [{ entries, contracts }] = await Promise.all([this.call('get', '/logbook'), this.loadPlaces()])
        Object.assign(this, { entries, contracts, loaded: true })
      } catch (error) {
        this.showError(error)
      }
    },
    getEntries (type) {
      return this.entries.filter(entry => entry.type === type)
    },
    async edit (item = undefined) {
      try {
        const [{ suppliers }, documents] = await Promise.all([this.call('get', '/suppliers'), CondominiumService.getDocuments(this.condoid)])
        const field = (key, options = {}) => ({ key, label: this.$t('logbook.' + key), ...options })
        this.editForm({
          title: this.$t(item ? 'form.edit' : 'logbook.add'), item, path: '/logbook',
          fields: [
            field('type', { type: 'select', items: this.getItems(this.types, 'logbook.sections.'), required: true }), { key: 'title', label: this.$t('manage.label'), required: true, hint: this.$t('logbook.title_help') },
            field('date', { type: 'date', required: true }), field('until', { type: 'date', hint: this.$t('logbook.until_help') }), this.placeField(), { key: 'supplier', label: this.$t('supplier.one'), type: 'select', items: suppliers.map(({ _id, name }) => ({ value: _id, label: name })) },
            field('company'), field('cost', { type: 'money' }), field('reference'), { key: 'document', label: this.$t('contract.document'), type: 'select', items: documents.filter(({ uploaded }) => uploaded).map(({ _id, name }) => ({ value: _id, label: name })) },
            { key: 'note', label: this.$t('supplier.note'), type: 'textarea' }
          ],
          values: { type: 'maintenance', date: getToday() }
        })
      } catch (error) {
        this.showError(error)
      }
    },
    complete (item) {
      this.openForm({
        title: this.$t('logbook.complete'), fields: [{ key: 'date', label: this.$t('sci.date'), type: 'date', required: true }, { key: 'cost', label: this.$t('logbook.cost'), type: 'money' }],
        values: { date: getToday(), cost: item.cost }, save: values => this.call('put', '/logbook/' + item._id + '/complete', values)
      })
    },
    async createDocument () {
      const created = await this.run(() => this.call('post', '/logbook/document'))
      if (created) {
        this.$router.push(this.link + 'document/' + created.document)
      }
    }
  }
}
</script>

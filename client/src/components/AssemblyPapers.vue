<template>
  <div class="pt-4">
    <p class="mb-4">{{ $t(canChoose ? 'meeting.assembly.papers_help' : 'meeting.assembly.papers_descr') }}</p>
    <v-alert v-if="canChoose" type="info" variant="tonal" class="mb-3">{{ $t('ag.share') }}</v-alert>
    <v-select v-if="canChoose && exercises.length > 0" v-model="exercise" :items="exercises" item-title="label" item-value="_id" :label="$t('accounting.exercise.title')" density="compact" max-width="260" @update:model-value="propose"></v-select>
    <v-data-table v-model="chosen" :headers="headers" :items="shown" item-value="_id" :show-select="canChoose">
      <template v-slot:item.date="{ item }">{{ item.date ? $date(item.date) : '' }}</template>
      <template v-slot:item.amount="{ item }"><MoneyValue v-if="item.amount !== undefined" :value="item.amount" nomark /></template>
      <template v-slot:item.type="{ item }">{{ item.type === 'file' ? $t('ag.file') : $t('meeting.assembly.paper_' + item.type) }}</template>
      <template v-slot:item.resolutions="{ item }">
        <v-select v-if="canChoose" :model-value="links[item._id] || []" :items="assembly.agenda" item-title="label" item-value="_id"
          multiple chips closable-chips hide-details density="compact" min-width="200" :label="$t('ag.link')" @update:model-value="link(item._id, $event)" />
        <span v-else>{{ assembly.agenda.filter(i => links[item._id]?.includes(i._id)).map(i => i.label).join(', ') }}</span>
      </template>
      <template v-slot:item.actions="{ item }">
        <v-btn icon="mdi-download" color="primary" variant="text" :title="$t('invoice.open')" @click="save(item)"></v-btn>
      </template>
      <template v-slot:no-data>{{ $t('form.nodata') }}</template>
    </v-data-table>
    <div v-if="canChoose" class="d-flex align-center ga-4 mt-4">
      <v-btn color="primary" :loading="sending" @click="share">{{ $t('meeting.assembly.papers_share', { count: chosen.length }) }}</v-btn>
      <span class="text-medium-emphasis">{{ $t('meeting.assembly.papers_shared', { count: shared }) }}</span>
    </div>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import MoneyValue from '@/components/MoneyValue.vue'
import ConnectorService from '@/services/ConnectorService'
import UIService from '@/services/UIService'

/** Invoices and contracts that the participants can read before the assembly. The managers choose them. */
export default {
  name: 'AssemblyPapers',
  components: {
    MoneyValue
  },
  props: {
    assembly: { type: Object, required: true }
  },
  emits: ['changed'],
  data: () => ({
    documents: [],
    exercises: [],
    exercise: undefined,
    editable: false,
    chosen: [],
    links: {},
    sending: false
  }),
  computed: {
    ...mapStores(useCondoStore),
    path () {
      return '/meeting/assembly/' + this.assembly._id + '/papers'
    },
    canChoose () {
      return this.editable && this.condoStore.hasWritePermission
    },
    shared () {
      return this.documents.filter(({ chosen }) => chosen).length
    },
    /** The ones of the year, the contracts, and what is already chosen. */
    shown () {
      return this.canChoose ? this.documents.filter(item => this.links[item._id]?.length || item.type === 'file' || item.chosen || this.isProposed(item)) : this.documents
    },
    headers () {
      return [
        { title: this.$t('docs.name'), key: 'label' }, { title: this.$t('docs.category'), key: 'type' }, { title: this.$t('docs.date'), key: 'date' },
        { title: this.$t('expense.value'), key: 'amount', align: 'end' }, { title: this.$t('meeting.assembly.agenda'), key: 'resolutions', sortable: false }, { title: '', key: 'actions', sortable: false }
      ]
    }
  },
  mounted: function () {
    this.load()
  },
  methods: {
    link (document, items) {
      this.links[document] = items
      if (items.length && !this.chosen.includes(document)) this.chosen.push(document)
    },
    isProposed ({ type, exercises }) {
      return type === 'contract' || !!exercises?.includes(this.exercise)
    },
    async load (links = this.assembly.paperLinks) {
      try {
        const { documents, exercises = [], accounts, editable = false } = await ConnectorService.call(this.assembly.condo, 'get', this.path)
        const list = documents.map(item => ({ ...item, chosen: item.chosen ?? true }))
        Object.assign(this, { documents: list, exercises, editable, exercise: accounts || (exercises.find(({ closed }) => closed) || exercises[0])?._id })
        this.links = {}
        for (const { document, item } of links || []) (this.links[document] ??= []).push(item)
        this.propose()
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    /** Everything is proposed the first time, then what the manager chose stays. */
    propose () {
      this.chosen = this.shown.filter(item => this.links[item._id]?.length || (this.shared > 0 ? item.chosen : item.type !== 'file')).map(({ _id }) => _id)
    },
    async share () {
      this.sending = true
      try {
        const links = this.chosen.flatMap(document => (this.links[document] || []).map(item => ({ document, item })))
        await ConnectorService.call(this.assembly.condo, 'put', this.path, { documents: this.chosen, links })
        await this.load(links)
        this.$emit('changed')
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.sending = false
      }
    },
    async save ({ _id, label, filetype = 'pdf' }) {
      try {
        await ConnectorService.save(this.assembly.condo, this.path + '/' + _id, label + '.' + filetype, filetype === 'pdf' ? 'application/pdf' : 'application/octet-stream')
      } catch (error) {
        UIService.showRestError(error)
      }
    }
  }
}
</script>

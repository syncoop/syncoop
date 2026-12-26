<template>
  <div class="pt-4">
    <p class="mb-4">{{ $t(canChoose ? 'meeting.assembly.papers_help' : 'meeting.assembly.papers_descr') }}</p>
    <v-select v-if="canChoose && exercises.length > 0" v-model="exercise" :items="exercises" item-title="label" item-value="_id" :label="$t('accounting.exercise.title')" density="compact" max-width="260" @update:model-value="propose"></v-select>
    <v-data-table v-model="chosen" :headers="headers" :items="shown" item-value="_id" :show-select="canChoose">
      <template v-slot:item.date="{ item }">{{ item.date ? $date(item.date) : '' }}</template>
      <template v-slot:item.amount="{ item }"><MoneyValue v-if="item.amount !== undefined" :value="item.amount" nomark /></template>
      <template v-slot:item.type="{ item }">{{ $t('meeting.assembly.paper_' + item.type) }}</template>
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
      return this.canChoose ? this.documents.filter(item => item.chosen || this.isProposed(item)) : this.documents
    },
    headers () {
      return [
        { title: this.$t('docs.name'), key: 'label' }, { title: this.$t('docs.category'), key: 'type' }, { title: this.$t('docs.date'), key: 'date' },
        { title: this.$t('expense.value'), key: 'amount', align: 'end' }, { title: '', key: 'actions', sortable: false }
      ]
    }
  },
  mounted: function () {
    this.load()
  },
  methods: {
    isProposed ({ type, exercises }) {
      return type === 'contract' || !!exercises?.includes(this.exercise)
    },
    async load () {
      try {
        const { documents, exercises = [], accounts, editable = false } = await ConnectorService.call(this.assembly.condo, 'get', this.path)
        const list = documents.map(item => ({ ...item, chosen: item.chosen ?? true }))
        Object.assign(this, { documents: list, exercises, editable, exercise: accounts || (exercises.find(({ closed }) => closed) || exercises[0])?._id })
        this.propose()
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    /** Everything is proposed the first time, then what the manager chose stays. */
    propose () {
      this.chosen = this.shown.filter(item => (this.shared > 0 ? item.chosen : true)).map(({ _id }) => _id)
    },
    async share () {
      this.sending = true
      try {
        await ConnectorService.call(this.assembly.condo, 'put', this.path, { documents: this.chosen })
        await this.load()
        this.$emit('changed')
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.sending = false
      }
    },
    async save ({ _id, label }) {
      try {
        await ConnectorService.save(this.assembly.condo, this.path + '/' + _id, label + '.pdf', 'application/pdf')
      } catch (error) {
        UIService.showRestError(error)
      }
    }
  }
}
</script>

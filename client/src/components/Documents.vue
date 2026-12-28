<template>
  <div>
    <ListFilter v-model="shown" :items="rows" :texts="getTexts" :selects="selects" :min="1" />
    <v-data-table :headers="headers" :items="shown" :items-per-page="25" :sort-by="[{ key: 'created', order: 'desc' }]">
      <template v-slot:item.created="{ item }">
        <label>{{ $datetime(item.created) }}</label>
      </template>
      <template v-slot:item.fullcategory="{ item }">
        <label>{{ item.fullcategory }}</label>
        <v-icon v-if="item.uploaded && item.forusers && condoStore.canAudit" size="small" class="ml-1" :title="$t('docs.readers_some')">mdi-lock</v-icon>
      </template>
      <template v-slot:item.name="{ item }">
        {{ item.name }}
        <div v-if="item.tags.length || item.effective">
          <v-chip v-for="tag in item.tags" :key="tag" size="x-small" class="me-1">{{ tagLabel(tag) }}</v-chip>
          <small v-if="item.effective">{{ $t('docs.effective') }} · {{ $date(item.effective + 'T12:00') }}</small>
        </div>
        <v-chip v-if="item.signed" size="x-small" color="success" prepend-icon="mdi-check-decagram" class="ml-1">{{ $t('sign.done') }}</v-chip>
      </template>
      <template v-slot:item.actions="{ item }">
        <v-btn color="primary" @click="downloadDocument(item)" icon variant="text">
          <v-icon class="mr-2">{{ item.filetype === 'pdf' ? 'mdi-eye' : 'mdi-download' }}</v-icon>
        </v-btn>
        <v-btn v-if="tools.some(tool => tool.portal || (tool.sign && !item.signed && item.filetype === 'pdf'))" icon="mdi-file-lock-outline" color="primary" variant="text" :title="$t('pdfsign.title')" @click="$refs.tools.show(item)" />
        <v-btn v-if="condoStore.hasWritePermission && item.uploaded" icon="mdi-pencil" color="primary" variant="text" :title="$t('form.edit')" @click="edit(item)"></v-btn>
        <v-btn v-if="condoStore.hasWritePermission && item.filetype === 'pdf'" icon="mdi-email-fast" color="primary" variant="text" :title="$t('mail.send')" @click="$refs.mail.open($route.params.condoid, item._id)"></v-btn>
        <v-btn v-if="condoStore.hasWritePermission && item.filetype === 'pdf' && !item.signed" icon="mdi-draw" color="primary" variant="text" :title="$t('sign.ask')" @click="$refs.signature.open($route.params.condoid, item._id)"></v-btn>
      </template>
      <template v-slot:no-data>
        <label>{{ $t('form.nodata') }}</label>
      </template>
    </v-data-table>
    <DocumentTools ref="tools" :key="$route.params.condoid" :condoid="$route.params.condoid" :tools="tools" />
    <MailDialog ref="mail" />
    <SignatureDialog ref="signature" @started="docid => $emit('signing', docid)" />
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import FormDialog from './FormDialog.vue'
import DocumentTools from './DocumentTools.vue'
import ListFilter from './ListFilter.vue'
import MailDialog from './MailDialog.vue'
import SignatureDialog from './SignatureDialog.vue'
import BankService from '../services/BankService'
import CondominiumService from '../services/CondominiumService'
import UIService from '@/services/UIService'
import { getYears } from '@/utils/filter'
import { tagOptions, tagsOf } from '@/utils/documentTags'

export default {
  name: 'Documents',
  components: {
    FormDialog,
    DocumentTools,
    ListFilter,
    MailDialog,
    SignatureDialog
  },
  props: ['documents'],
  emits: ['changed', 'signing'],
  computed: {
    ...mapStores(useCondoStore),
    rows () {
      return (this.documents || []).map(item => ({ ...item, tags: tagsOf(item), fullcategory: this.$t('docs.categories.' + item.category) }))
    },
    options () {
      return tagOptions(this.condoStore, this.documents || [], this.$t)
    },
    selects () {
      const categories = new Map(this.rows.map(({ category, fullcategory }) => [category, fullcategory]))
      return [
        { key: 'tag', label: this.$t('docs.tags'), items: [...new Set(this.rows.flatMap(tagsOf))].map(value => ({ value, label: this.tagLabel(value) })), test: ({ tags }, value) => tags.includes(value) },
        { key: 'category', label: this.$t('docs.category'), items: [...categories].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label)), test: ({ category }, value) => category === value },
        { key: 'year', label: this.$t('form.year'), items: getYears(this.rows.map(({ created }) => created)).map(year => ({ value: year, label: String(year) })), test: ({ created }, value) => new Date(created).getFullYear() === value }
      ]
    }
  },
  data: () => ({
    tools: [],
    sending: false,
    shown: [],
    headers: []
  }),
  watch: {
    '$route.params.condoid': {
      immediate: true,
      async handler (id) {
        this.tools = []
        if (!id) return
        try {
          const tools = await BankService.call(id, 'get', '/document/tools')
          if (id === this.$route.params.condoid) this.tools = tools
        } catch (error) {
          UIService.showRestError(error)
        }
      }
    }
  },
  mounted: function () {
    this.headers = [{
      title: this.$t('docs.name'),
      key: 'name',
      sortable: true
    }, {
      title: this.$t('docs.date'),
      key: 'created',
      sortable: true
    }, {
      title: this.$t('docs.category'),
      key: 'fullcategory',
      sortable: true
    }, {
      title: this.$t('form.actions'),
      key: 'actions',
      sortable: false
    }]
  },
  methods: {
    tagLabel (tag) {
      return this.options.find(option => option.value === tag)?.title || tag
    },
    getTexts ({ name, fullcategory, tags }) {
      return [name, fullcategory, ...tags.map(this.tagLabel)]
    },
    async edit (item) {
      const condoid = this.$route.params.condoid
      try {
        const [members, categories] = await Promise.all([BankService.call(condoid, 'get', '/document/readers'), CondominiumService.getDocumentsCategories(condoid)])
        this.$refs.dialog.open({
          title: this.$t('form.edit'),
          fields: ({ limited }) => [
            { key: 'name', label: this.$t('docs.name'), required: true },
            { key: 'category', label: this.$t('docs.category'), type: 'select', required: true, items: [...new Set([...categories, 'misc', item.category])].map(value => ({ value, label: this.$t('docs.categories.' + value) })) },
            { key: 'tags', label: this.$t('docs.tags'), type: 'combobox', multiple: true, items: this.options, hint: this.$t('docs.tags_help') },
            { key: 'effective', label: this.$t('docs.effective'), type: 'date' },
            { key: 'limited', label: this.$t('docs.readers_limited'), type: 'checkbox' },
            ...(limited ? [{ key: 'readers', label: this.$t('docs.readers'), type: 'select', multiple: true, hint: this.$t('docs.readers_help'), items: members.map(({ _id, name }) => ({ value: _id, label: name })) }] : [])
          ],
          values: { name: item.name, category: item.category, tags: item.tags, effective: item.effective, limited: !!item.forusers, readers: item.forusers || [] },
          save: ({ limited, readers, effective, ...values }) => BankService.call(condoid, 'put', '/document/' + item._id, { ...values, effective: effective || null, readers: limited ? readers || [] : null }), saved: () => this.$emit('changed')
        })
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    downloadDocument (item) {
      CondominiumService.saveDocument(this.$route.params.condoid, item).catch(UIService.showRestError)
    }
  }
}
</script>

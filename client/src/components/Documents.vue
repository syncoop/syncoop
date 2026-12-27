<template>
  <div>
    <ListFilter v-model="shown" :items="rows" :texts="getTexts" :selects="selects" />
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
        <v-chip v-if="item.signed" size="x-small" color="success" prepend-icon="mdi-check-decagram" class="ml-1">{{ $t('sign.done') }}</v-chip>
      </template>
      <template v-slot:item.actions="{ item }">
        <v-btn color="primary" @click="downloadDocument(item._id, item.name + '.' + item.filetype)" icon variant="text">
          <v-icon class="mr-2">{{ item.filetype === 'pdf' ? 'mdi-eye' : 'mdi-download' }}</v-icon>
        </v-btn>
        <v-btn v-if="condoStore.hasWritePermission && item.uploaded" icon="mdi-pencil" color="primary" variant="text" :title="$t('form.edit')" @click="edit(item)"></v-btn>
        <v-btn v-if="condoStore.hasWritePermission && item.filetype === 'pdf'" icon="mdi-email-fast" color="primary" variant="text" :title="$t('mail.send')" @click="$refs.mail.open($route.params.condoid, item._id)"></v-btn>
        <v-btn v-if="condoStore.hasWritePermission && item.filetype === 'pdf' && !item.signed" icon="mdi-draw" color="primary" variant="text" :title="$t('sign.ask')" @click="$refs.signature.open($route.params.condoid, item._id)"></v-btn>
      </template>
      <template v-slot:no-data>
        <label>{{ $t('form.nodata') }}</label>
      </template>
    </v-data-table>
    <MailDialog ref="mail" />
    <SignatureDialog ref="signature" @started="docid => $emit('signing', docid)" />
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import FormDialog from './FormDialog.vue'
import ListFilter from './ListFilter.vue'
import MailDialog from './MailDialog.vue'
import SignatureDialog from './SignatureDialog.vue'
import BankService from '../services/BankService'
import CondominiumService from '../services/CondominiumService'
import UIService from '@/services/UIService'
import { getYears } from '@/utils/filter'

export default {
  name: 'Documents',
  components: {
    FormDialog,
    ListFilter,
    MailDialog,
    SignatureDialog
  },
  props: ['documents'],
  emits: ['changed', 'signing'],
  computed: {
    ...mapStores(useCondoStore),
    rows () {
      return (this.documents || []).map(item => ({ ...item, fullcategory: this.$t('docs.categories.' + item.category) }))
    },
    selects () {
      const categories = new Map(this.rows.map(({ category, fullcategory }) => [category, fullcategory]))
      return [
        { key: 'category', label: this.$t('docs.category'), items: [...categories].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label)), test: ({ category }, value) => category === value },
        { key: 'year', label: this.$t('form.year'), items: getYears(this.rows.map(({ created }) => created)).map(year => ({ value: year, label: String(year) })), test: ({ created }, value) => new Date(created).getFullYear() === value }
      ]
    }
  },
  data: () => ({
    sending: false,
    shown: [],
    headers: []
  }),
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
    getTexts ({ name, fullcategory }) {
      return [name, fullcategory]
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
            { key: 'limited', label: this.$t('docs.readers_limited'), type: 'checkbox' },
            ...(limited ? [{ key: 'readers', label: this.$t('docs.readers'), type: 'select', multiple: true, hint: this.$t('docs.readers_help'), items: members.map(({ _id, name }) => ({ value: _id, label: name })) }] : [])
          ],
          values: { name: item.name, category: item.category, limited: !!item.forusers, readers: item.forusers || [] },
          save: ({ limited, readers, ...values }) => BankService.call(condoid, 'put', '/document/' + item._id, { ...values, readers: limited ? readers || [] : null }), saved: () => this.$emit('changed')
        })
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    downloadDocument (docid, filename) {
      CondominiumService.downloadDocument(this.$route.params.condoid, docid).then(
        (data) => {
          const fileURL = window.URL.createObjectURL(new Blob([data]))
          const fileLink = document.createElement('a')
          fileLink.href = fileURL
          fileLink.setAttribute('download', filename)
          document.body.appendChild(fileLink)
          fileLink.click()
        },
        UIService.showRestError
      )
      return '/condominium/' + this.$route.params.condoid + '/documents/' + docid
    }
  }
}
</script>

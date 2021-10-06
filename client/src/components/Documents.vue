<template>
  <div>
    <v-data-table :headers="headers" :items="documents" sort-by="name">
      <template v-slot:item.date="{ item }">
        <label>{{ new Date(item.created).toLocaleString() }}</label>
      </template>
      <template v-slot:item.fullcategory="{ item }">
        <label>{{ $t('docs.categories.' + item.category) }}</label>
      </template>
      <template v-slot:item.actions="{ item }">
        <v-btn color="primary" @click="downloadDocument(item._id, item.name + '.' + item.filetype)" icon>
          <v-icon class="mr-2">mdi-eye</v-icon>
        </v-btn>
      </template>
      <template v-slot:no-data>
        <label>{{ $t('form.nodata') }}</label>
      </template>
    </v-data-table>
  </div>
</template>

<script>
import CondominiumService from '../services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'Documents',
  props: ['documents'],
  data: () => ({
    sending: false,
    headers: []
  }),
  mounted: function () {
    this.headers = [{
      text: this.$t('docs.name'),
      value: 'name',
      sortable: true
    }, {
      text: this.$t('docs.date'),
      value: 'date',
      sortable: true
    }, {
      text: this.$t('docs.category'),
      value: 'fullcategory',
      sortable: true
    }, {
      text: this.$t('form.actions'),
      value: 'actions',
      sortable: false
    }]
  },
  methods: {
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

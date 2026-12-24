<template>
  <div>
    <v-data-table :headers="headers" :items="documents" :sort-by="[{ key: 'name' }]">
      <template v-slot:item.date="{ item }">
        <label>{{ $datetime(item.created) }}</label>
      </template>
      <template v-slot:item.fullcategory="{ item }">
        <label>{{ $t('docs.categories.' + item.category) }}</label>
      </template>
      <template v-slot:item.actions="{ item }">
        <v-btn color="primary" @click="downloadDocument(item._id, item.name + '.' + item.filetype)" icon variant="text">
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
      title: this.$t('docs.name'),
      key: 'name',
      sortable: true
    }, {
      title: this.$t('docs.date'),
      key: 'date',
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

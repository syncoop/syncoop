<template>
  <div>
    <md-table v-model="documents" md-sort="name" md-sort-order="asc" md-card :disabled="sending">
      <md-table-row slot="md-table-row" slot-scope="{ item }">
        <md-table-cell :md-label="$t('docs.name')" md-sort-by="name">{{ item.name }}</md-table-cell>
        <md-table-cell :md-label="$t('docs.date')" md-sort-by="date">{{ new Date(item.created).toLocaleString() }}</md-table-cell>
        <md-table-cell :md-label="$t('docs.category')" md-sort-by="category">{{ $t('docs.categories.' + item.category) }}</md-table-cell>
        <md-table-cell :md-label="$t('form.actions')"><md-button class="md-icon-button md-primary" @click="downloadDocument(item._id, item.name + '.' + item.filetype)"><md-icon>visibility</md-icon></md-button></md-table-cell>
      </md-table-row>
    </md-table>

    <md-snackbar :md-active.sync="showError">{{ latestError }}</md-snackbar>
  </div>
</template>

<script>
import CondominiumService from '../services/CondominiumService'

export default {
  name: 'Documents',
  props: ['condoid', 'userid'],
  data: () => ({
    documents: [],
    showError: false,
    latestError: null,
    sending: false
  }),
  mounted: function () {
    CondominiumService.getDocuments(this.condoid).then(
      (documents) => {
        this.documents = documents
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  },
  methods: {
    downloadDocument (docid, filename) {
      CondominiumService.getDocument(this.condoid, docid).then(
        (data) => {
          const fileURL = window.URL.createObjectURL(new Blob([data]))
          const fileLink = document.createElement('a')
          fileLink.href = fileURL
          fileLink.setAttribute('download', filename)
          document.body.appendChild(fileLink)
          fileLink.click()
        },
        error => {
          this.showError = true
          this.latestError = error
        }
      )
      return '/condominium/' + this.condoid + '/documents/' + docid
    }
  }
}
</script>

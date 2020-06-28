<template>
  <div>
    <md-tabs>
      <md-tab id="tab-summary" :md-label="$t('docs.title')">
        <Documents :documents="documents" />
      </md-tab>
      <md-tab id="tab-edit" :md-label="$t('docs.upload')">
        <UploadDocumentForm :condoid="$route.params.condoid" />
      </md-tab>
    </md-tabs>
    <md-snackbar :md-active.sync="showError">{{ latestError }}</md-snackbar>
  </div>
</template>

<script>
import Documents from '../../components/Documents.vue'
import UploadDocumentForm from '../../components/form/UploadDocumentForm.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'CondoDocuments',
  data: () => ({
    documents: [],
    showError: false,
    latestError: null,
    sending: false
  }),
  components: {
    Documents,
    UploadDocumentForm
  },
  mounted: function () {
    CondominiumService.getDocuments(this.$route.params.condoid).then(
      (documents) => {
        this.documents = documents
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  }
}
</script>

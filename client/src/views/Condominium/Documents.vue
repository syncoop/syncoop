<template>
  <div>
    <v-tabs>
      <v-tab href="#summary">
        {{ $t('docs.title') }}
      </v-tab>
      <v-tab-item id="summary" key="summary">
        <Documents :documents="documents" />
      </v-tab-item>

      <v-tab href="#upload">
        {{ $t('docs.upload') }}
      </v-tab>
      <v-tab-item id="upload" key="upload">
        <UploadDocumentForm :condoid="$route.params.condoid" />
      </v-tab-item>
    </v-tabs>
    <v-snackbar v-model="showError">{{ latestError }}</v-snackbar>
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

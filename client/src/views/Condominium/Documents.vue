<template>
  <div>
    <v-tabs>
      <v-tab href="#summary">
        {{ $t('docs.title') }}
      </v-tab>
      <v-tab-item id="summary" key="summary">
        <Documents :documents="documents" />
      </v-tab-item>

      <v-tab href="#upload" v-if="$store.getters['condo/hasWritePermission']">
        {{ $t('docs.upload') }}
      </v-tab>
      <v-tab-item id="upload" key="upload" v-if="$store.getters['condo/hasWritePermission']">
        <UploadDocumentForm :condoid="$route.params.condoid" />
      </v-tab-item>
    </v-tabs>
  </div>
</template>

<script>
import Documents from '../../components/Documents.vue'
import UploadDocumentForm from '../../components/form/UploadDocumentForm.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'CondoDocuments',
  data: () => ({
    documents: [],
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
      UIService.showRestError
    )
  }
}
</script>

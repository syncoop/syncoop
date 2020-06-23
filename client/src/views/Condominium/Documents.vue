<template>
  <div>
    <md-tabs>
      <md-tab id="tab-summary" :md-label="$t('docs.title')">
        <Documents :condoid="$route.params.condoid" />
      </md-tab>
      <md-tab id="tab-edit" :md-label="$t('docs.upload')">
        <UploadDocumentForm :condoid="$route.params.condoid" />
      </md-tab>
    </md-tabs>
  </div>
</template>

<script>
import Documents from '../../components/Documents.vue'
import UploadDocumentForm from '../../components/form/UploadDocumentForm.vue'

export default {
  name: 'CondoDocuments',
  components: {
    Documents,
    UploadDocumentForm
  }
}
</script>

<template>
  <div>
    <div class="md-title" v-if="documents && documents.length > 0">{{ documents[0].name }}</div>
    <br />
    <Documents :documents="documents" />

    <md-snackbar :md-active.sync="showError">{{ latestError }}</md-snackbar>
  </div>
</template>

<script>
import Documents from '../../components/Documents.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'CondoDocument',
  data: () => ({
    documents: [],
    showError: false,
    latestError: null
  }),
  components: {
    Documents
  },
  mounted: function () {
    CondominiumService.getDocument(this.$route.params.condoid, this.$route.params.docid).then(
      (document) => {
        this.documents = [document]
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  }
}
</script>

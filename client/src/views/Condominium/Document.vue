<template>
  <div>
    <h3 class="v-heading text-h3 mb-5" v-if="documents && documents.length > 0">{{ documents[0].name }}</h3>
    <br />
    <Documents :documents="documents" />

    <v-snackbar v-model="showError">{{ latestError }}</v-snackbar>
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

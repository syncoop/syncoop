<template>
  <div>
    <h3 class="text-headline-large mb-5" v-if="documents && documents.length > 0">{{ documents[0].name }}</h3>
    <br />
    <Documents :documents="documents" @changed="refresh" />
  </div>
</template>

<script>
import Documents from '../../components/Documents.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'CondoDocument',
  data: () => ({
    documents: []
  }),
  components: {
    Documents
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    refresh () {
      CondominiumService.getDocument(this.$route.params.condoid, this.$route.params.docid).then(
        (document) => {
          this.documents = [document]
        },
        UIService.showRestError
      )
    }
  }
}
</script>

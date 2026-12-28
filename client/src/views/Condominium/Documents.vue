<template>
  <div>
    <h3 class="text-headline-large mb-5">{{ $t('menu.documents') }}</h3>
    <v-tabs v-model="tab">
      <v-tab value="summary">
        {{ $t('docs.title') }}
      </v-tab>
      <v-tab value="upload" v-if="condoStore.hasWritePermission">
        {{ $t('docs.upload') }}
      </v-tab>
    </v-tabs>
    <v-tabs-window v-model="tab">
      <v-tabs-window-item value="summary">
        <Documents :documents="documents" @changed="refresh" />
      </v-tabs-window-item>
      <v-tabs-window-item value="upload" v-if="condoStore.hasWritePermission">
        <UploadDocumentForm :condoid="$route.params.condoid" :documents="documents" @uploaded="tab = 'summary'; refresh()" />
      </v-tabs-window-item>
    </v-tabs-window>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import Documents from '../../components/Documents.vue'
import UploadDocumentForm from '../../components/form/UploadDocumentForm.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'CondoDocuments',
  data: () => ({
    tab: 'summary',
    documents: [],
    sending: false
  }),
  components: {
    Documents,
    UploadDocumentForm
  },
  computed: {
    ...mapStores(useCondoStore)
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    refresh () {
      CondominiumService.getDocuments(this.$route.params.condoid).then(
        (documents) => {
          this.documents = documents
        },
        UIService.showRestError
      )
    }
  }
}
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-center ga-3 mb-5">
      <h3 class="text-headline-large">{{ $t('menu.documents') }}</h3>
      <v-spacer />
      <DocumentGenerator :key="$route.params.condoid" @created="refresh" />
    </div>
    <v-tabs v-model="tab">
      <v-tab value="summary">
        {{ $t('docs.title') }}
      </v-tab>
      <v-tab v-if="privateItems.length" value="private" prepend-icon="mdi-lock-outline">
        {{ $t('docs.private.title') }} ({{ privateItems.length }})
      </v-tab>
      <v-tab value="upload" v-if="condoStore.hasWritePermission">
        {{ $t('docs.upload') }}
      </v-tab>
    </v-tabs>
    <v-tabs-window v-model="tab">
      <v-tabs-window-item value="summary">
        <Documents :documents="documents" @changed="refresh" />
      </v-tabs-window-item>
      <v-tabs-window-item v-if="privateItems.length" value="private">
        <v-alert type="info" variant="tonal" density="compact" class="my-3">{{ $t('docs.private.help') }}</v-alert>
        <PrivateFileList overview :condoid="$route.params.condoid" :items="privateItems" :editable="condoStore.canParticipate" @change="loadPrivateFiles" />
      </v-tabs-window-item>
      <v-tabs-window-item value="upload" v-if="condoStore.hasWritePermission">
        <UploadDocumentForm :condoid="$route.params.condoid" :documents="documents" @uploaded="tab = 'summary'; refresh()" />
      </v-tabs-window-item>
    </v-tabs-window>
  </div>
</template>

<script>
import DocumentGenerator from '@/components/documents/DocumentGenerator.vue'
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import PrivateFileList from '@/components/sci/PrivateFileList.vue'
import SCIService from '@/services/SCIService'
import { support } from '@/services/support'
import Documents from '../../components/Documents.vue'
import UploadDocumentForm from '../../components/form/UploadDocumentForm.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'CondoDocuments',
  data: () => ({
    tab: 'summary',
    documents: [],
    privateItems: []
  }),
  components: {
    DocumentGenerator,
    PrivateFileList,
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
    async loadPrivateFiles () {
      const { condoid } = this.$route.params
      if (!this.condoStore.isSCI || support.value) return
      try {
        const { items } = await SCIService.get(condoid, '/private-files')
        if (condoid !== this.$route.params.condoid) return
        if (!items.length && this.tab === 'private') this.tab = 'summary'
        this.privateItems = items
      } catch (error) {
        this.privateItems = []
        if (this.tab === 'private') this.tab = 'summary'
        UIService.showRestError(error)
      }
    },
    refresh () {
      this.loadPrivateFiles()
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

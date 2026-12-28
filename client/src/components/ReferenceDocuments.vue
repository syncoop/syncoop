<template>
  <v-card v-if="documents && groups.length" class="mt-6">
    <v-card-title class="text-wrap">{{ $t('docs.reference') }}</v-card-title>
    <v-list>
      <template v-for="{ tag, files, current } in groups" :key="tag">
        <v-list-item>
          <v-list-item-title class="text-wrap">{{ $t('docs.tags_list.' + tag) }}</v-list-item-title>
          <v-list-item-subtitle v-if="!files.length">{{ $t('docs.missing') }}</v-list-item-subtitle>
          <template v-slot:append v-if="store.hasWritePermission">
            <v-btn icon="mdi-upload-outline" variant="text" color="primary" :title="$t('docs.upload') + ' · ' + $t('docs.tags_list.' + tag)" @click="upload = tag" />
          </template>
        </v-list-item>
        <v-list-item v-for="file in files" :key="file._id" class="ps-8" prepend-icon="mdi-download-outline" @click="open(file)">
          <v-list-item-title class="text-wrap">{{ file.name }}</v-list-item-title>
          <v-list-item-subtitle class="text-wrap">
            <v-chip v-if="current === file" size="x-small" color="success">{{ $t(file.effective && tag !== 'kbis' ? 'docs.current' : 'docs.latest') }}</v-chip>
            {{ file.effective ? $t('docs.effective') + ' · ' + $date(file.effective + 'T12:00') : $datetime(file.created) }}
          </v-list-item-subtitle>
        </v-list-item>
      </template>
    </v-list>
    <v-dialog :model-value="!!upload" max-width="680" persistent>
      <UploadDocumentForm v-if="upload" :condoid="condoid" :documents="documents" :initial-tag="upload" @cancel="upload = ''" @uploaded="uploaded" />
    </v-dialog>
  </v-card>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useCondoStore } from '@/store/condo'
import { references, versions } from '@/utils/documentTags'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import UploadDocumentForm from './form/UploadDocumentForm.vue'

const emit = defineEmits(['uploaded'])
const route = useRoute()
const router = useRouter()
const store = useCondoStore()
const condoid = computed(() => route.params.condoid)
const documents = ref()
const upload = ref('')
const groups = computed(() => {
  const today = new Date().toLocaleDateString('sv-SE')
  return references(store).map(tag => versions(documents.value, tag, today))
    .filter(group => group.files.length || store.hasWritePermission)
})

async function refresh () {
  const id = condoid.value
  if (!id || store.isOwner) return
  try {
    const files = await CondominiumService.getDocuments(id)
    if (condoid.value !== id) return
    documents.value = files
  } catch (error) {
    UIService.showRestError(error)
  }
}

function uploaded () {
  upload.value = ''
  emit('uploaded')
  refresh()
}

watch([() => route.query.reference, documents], ([tag, files]) => {
  if (files && store.hasWritePermission && references(store).includes(tag)) {
    upload.value = tag
    router.replace({ query: { ...route.query, reference: undefined } })
  }
})

watch(condoid, () => {
  documents.value = undefined
  upload.value = ''
  refresh()
}, { immediate: true })

async function open (file) {
  try {
    await CondominiumService.saveDocument(condoid.value, file)
  } catch (error) {
    UIService.showRestError(error)
  }
}
</script>

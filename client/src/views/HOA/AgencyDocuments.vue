<template>
  <div v-if="app">
    <DossierFacileStatus v-if="app.dfc" :dfc="app.dfc" />
    <span v-else-if="app.expires">{{ app.expires.slice(0, 10) }} · {{ app.received.includes(-1) ? tr('Lien à vérifier', 'Link to check') : app.complete ? tr('Complet', 'Complete') : tr('Incomplet', 'Incomplete') }}</span>
    <v-btn v-if="app.dfc?.available" @click="open(-1)">DossierFacile</v-btn>
    <template v-for="(label, i) in app.dfc ? [] : ['DossierFacile', ...app.documents]" :key="i">
      <v-btn v-if="i || app.received.includes(-1)" :disabled="!app.received.includes(i - 1)" @click="open(i - 1)">{{ label }}</v-btn>
    </template>
    <v-alert v-if="error" type="warning">{{ tr('Pièce indisponible', 'Document unavailable') }}</v-alert>
  </div>
</template>
<script setup>
import DossierFacileStatus from '@/components/DossierFacileStatus.vue'
import { ref, computed } from 'vue'
import api from '@/services/HOAService'
import { useOfficeText, downloadFile } from './officeText'
const props = defineProps({ hoa: String, record: Object })
const app = computed(() => props.record.application)
const { tr } = useOfficeText()
const error = ref(false)
async function open (slot) {
  try {
    const file = await api.applicationDocument(props.hoa, props.record._id, slot)
    if (slot === -1) window.open(file.url, '_blank', 'noopener,noreferrer')
    else downloadFile(file, 'document-' + slot + (file.type === 'application/pdf' ? '.pdf' : '.jpg'))
  } catch { error.value = true }
}
</script>

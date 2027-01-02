<template>
  <div>
    <div class="my-3">
      <strong>{{ feed.name }} · {{ sale ? tr('Ventes de toute l’organisation', 'Organisation-wide sales') : tr('Locations de toute l’organisation', 'Organisation-wide rentals') }}</strong>
      <v-select v-if="!feed.provider" v-model="format" :items="['xml', 'json']" density="compact" hide-details />
      <v-btn variant="text" @click="download">{{ tr('Télécharger', 'Download') }}</v-btn>
      <v-btn variant="text" @click="share(false)">{{ feed.shared ? tr('Remplacer le lien', 'Rotate link') : tr('Créer le lien privé', 'Create private link') }}</v-btn>
      <v-btn v-if="feed.shared" variant="text" @click="share(true)">{{ tr('Révoquer', 'Revoke') }} ({{ feed.shared }})</v-btn>
      <v-text-field v-if="link" readonly :model-value="link" :label="tr('Lien privé à conserver', 'Save this private link')" />
    </div>
    <AgencyReso v-if="feed.provider === 'reso' + feed.transaction" :hoa="hoa" :transaction="feed.transaction" @refresh="emit('refresh')" />
    <FormDialog ref="dialog" />
  </div>
</template>
<script setup>
import { ref } from 'vue'
import AgencyReso from './AgencyReso.vue'
import FormDialog from '@/components/FormDialog.vue'
import api from '@/services/HOAService'
import UIService from '@/services/UIService'
import { downloadFile } from './officeText'
import { useAgency } from './agency'

const props = defineProps({ hoa: String, feed: Object })
const emit = defineEmits(['refresh'])
const { tr } = useAgency()
const dialog = ref()
const sale = props.feed.transaction === 'sale'
const provider = props.feed.provider || 'salesexport'
const format = ref(props.feed.provider ? 'json' : props.feed.shared || 'xml')
const link = ref()
async function download () {
  try {
    downloadFile(await api.agencyFeed(props.hoa, provider, format.value), provider + '.' + format.value)
  } catch (error) { UIService.showRestError(error) }
}
function share (revoke) {
  dialog.value.open({
    title: revoke ? tr('Révoquer le lien ?', 'Revoke link?') : tr('Partager toutes les annonces de ce flux ?', 'Share all listings in this feed?'),
    text: props.feed.name + ' · ' + tr('Le lien précédent sera invalidé.', 'The previous link will stop working.'), confirm: true,
    save: () => api.agencyShare(props.hoa, provider, revoke ? { revoke } : { share: true, format: format.value }),
    saved: url => { link.value = url; emit('refresh') }
  })
}
</script>

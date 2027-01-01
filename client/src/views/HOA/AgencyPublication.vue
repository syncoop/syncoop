<template>
  <v-dialog v-model="open" max-width="620" :persistent="busy">
    <template #activator="{ props }">
      <v-btn v-bind="props" variant="text">{{ tr('Diffusion', 'Distribution') }}</v-btn>
    </template>
    <v-card :title="listing.label" :loading="busy">
      <v-card-text>
        <p>{{ money(listing.rent) }}</p>
        <v-alert type="info" variant="tonal" class="my-3">{{ tr('Le titre, le loyer et ce texte seront transmis au prestataire choisi. Retirez les données privées.', 'The selected provider receives the title, rent and text. Remove private data.') }}</v-alert>
        <v-textarea v-model="text" maxlength="3000" counter :label="tr('Texte public', 'Public text')" />
        <v-alert v-if="error" type="warning">{{ error }}</v-alert>
        <div v-for="channel in channels" :key="channel.id" class="d-flex align-center flex-wrap ga-2 my-3">
          <strong>{{ channel.name }}</strong>
          <small>{{ channel.global ? tr('Compte global', 'Global account') : tr('Compte agence', 'Agency account') }}</small>
          <v-chip v-if="channel.test" size="small">Test</v-chip>
          <v-btn v-if="channel.kind === 'aiprovider'" :disabled="disabled" @click="send(channel, 'draft')">{{ tr('Proposer un texte', 'Draft text') }}</v-btn>
          <template v-else>
            <v-btn :disabled="disabled" @click="send(channel, 'publish')">{{ published(channel) ? tr('Mettre à jour', 'Update') : tr('Publier', 'Publish') }}</v-btn>
            <v-btn v-if="published(channel)" :disabled="busy" @click="send(channel, 'withdraw')">{{ tr('Retirer', 'Withdraw') }}</v-btn>
          </template>
        </div>
      </v-card-text>
      <v-card-actions><v-btn :disabled="busy" @click="open = false">{{ tr('Fermer', 'Close') }}</v-btn></v-card-actions>
    </v-card>
  </v-dialog>
</template>
<script setup>
import { ref, computed } from 'vue'
import api from '@/services/HOAService'
import { useAgency } from './agency'
const props = defineProps({ hoa: String, listing: Object, channels: Array })
const emit = defineEmits(['refresh'])
const { tr, money, label } = useAgency()
const open = ref(false)
const busy = ref(false)
const text = ref(props.listing.note || '')
const error = ref('')
const disabled = computed(() => busy.value || !text.value.trim() || props.listing.stage !== 'open')
const published = channel => props.listing.publications?.findLast(e => e.provider === channel.id)?.published
async function send (channel, action) {
  const prompt = { draft: tr('Transmettre à', 'Send to'), publish: tr('Publier sur', 'Publish on'), withdraw: tr('Retirer de', 'Withdraw from') }
  if (!window.confirm(prompt[action] + ' ' + channel.name + ' ?')) return
  busy.value = true
  error.value = ''
  try {
    const result = await api.office(props.hoa, '/agency/listing/' + props.listing._id, {
      provider: channel.id, global: channel.global, test: channel.test, action, text: text.value
    })
    if (result.draft) text.value = result.draft
    else emit('refresh')
  } catch (e) {
    error.value = e.response?.data?.message || label('error')
  } finally { busy.value = false }
}
</script>

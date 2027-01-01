<template>
  <v-divider class="my-4" />
  <h3>{{ tr('Réseaux sociaux · Location', 'Social networks · Rental') }}</h3>
  <v-select v-model="provider" class="mt-3" :items="options" :disabled="busy" :label="tr('Compte de publication', 'Publishing account')" />
  <template v-if="provider">
    <v-alert v-if="error" type="warning">{{ error }}</v-alert>
    <v-alert v-if="post" class="mb-3" variant="tonal" :type="['verify', 'blocked'].includes(post.state) ? 'warning' : 'info'">
      {{ states[post.state] }} · {{ post.destination }} {{ post.remote || '' }}
      <p v-if="post.state === 'scheduled' && post.due">{{ new Date(post.due).toLocaleString() }}</p>
    </v-alert>
    <details v-if="previous?.history?.length" class="mb-3">
      <summary>{{ tr('Historique de publication', 'Publishing history') }}</summary>
      <p v-for="(event, i) of previous.history" :key="i">{{ new Date(event.updated).toLocaleString() }} · {{ states[event.state] }} {{ event.remote }}</p>
    </details>
    <div v-if="['published', 'manualRemoval', 'retiring'].includes(post?.state)" class="d-flex flex-wrap ga-2 mb-3">
      <v-btn v-if="channel?.removable && channel.destination === post.destination" :disabled="busy" @click="act('remove')">{{ tr('Supprimer sur le réseau', 'Delete on network') }}</v-btn>
      <v-btn :disabled="busy" @click="act('removed')">{{ tr('Confirmer le retrait manuel', 'Confirm manual removal') }}</v-btn>
    </div>
    <v-textarea :model-value="message" readonly auto-grow rows="3" :label="tr('Aperçu du texte public', 'Public text preview')" :counter="channel?.limit" />
    <v-text-field v-if="post?.photo || channel?.image" v-model.trim="photo" :readonly="!!post" type="url" :label="tr('Photo JPEG publique (HTTPS)', 'Public JPEG photo (HTTPS)')" />
    <div v-if="channel?.manual" class="d-flex flex-wrap ga-2">
      <v-btn v-if="native" :disabled="disabled" @click="share(true)">{{ tr('Partager…', 'Share…') }}</v-btn>
      <v-btn :disabled="disabled" @click="share(false)">{{ copied ? tr('Copié', 'Copied') : tr('Copier le texte', 'Copy text') }}</v-btn>
    </div>
    <template v-else>
      <v-text-field v-if="canSend" v-model="date" type="datetime-local" clearable :label="tr('Programmation facultative (heure locale)', 'Optional schedule (local time)')" />
      <div class="d-flex flex-wrap ga-2">
        <v-btn v-if="canSend" color="primary" :disabled="disabled || invalidDate" @click="act(post ? 'approve' : date ? 'schedule' : 'send')">
          {{ date ? tr('Programmer', 'Schedule') : post ? tr('Valider et publier', 'Approve and publish') : tr('Publier maintenant', 'Publish now') }}
        </v-btn>
        <v-btn v-if="!post && channel && !date" :disabled="disabled" @click="act('review')">{{ tr('Enregistrer pour validation', 'Save for review') }}</v-btn>
        <v-btn v-if="['scheduled', 'review', 'blocked', 'verify'].includes(post?.state)" :disabled="busy" @click="act('cancel')">{{ tr('Annuler dans Syncoop', 'Cancel in Syncoop') }}</v-btn>
      </div>
    </template>
  </template>
</template>
<script setup>
import { computed, ref, watch } from 'vue'
import api from '@/services/HOAService'
import { useAgency } from './agency'
const props = defineProps({ hoa: String, listing: Object, channels: Array, text: String })
const emit = defineEmits(['refresh'])
const { tr, money } = useAgency()
const provider = ref('')
const error = ref('')
const busy = ref(false)
const copied = ref(false)
const photo = ref('')
const date = ref('')
const native = !!navigator.share
const states = {
  ready: tr('Prêt', 'Ready'), cancelled: tr('Annulé', 'Cancelled'), retiring: tr('Retrait programmé', 'Removal queued'),
  removing: tr('Retrait en cours', 'Removing'), removed: tr('Retiré', 'Removed'),
  manualRemoval: tr('Retrait à vérifier sur le réseau', 'Check removal on the network'),
  review: tr('À valider', 'Pending approval'), scheduled: tr('Programmé', 'Scheduled'), sending: tr('Envoi en cours', 'Sending'),
  published: tr('Publié', 'Published'), blocked: tr('Envoi bloqué. Vérifiez le compte et l’annonce.', 'Blocked. Check the account and listing.'),
  verify: tr('Envoi non confirmé. Vérifiez le réseau avant tout nouvel envoi.', 'Unconfirmed. Check the network before sending again.')
}
const options = computed(() => {
  const items = props.channels.map(c => ({ value: c.id, title: [c.name, c.destination].filter(Boolean).join(' · ') }))
  for (const p of props.listing.social || []) {
    if (p.state !== 'cancelled' && !items.some(i => i.value === p.provider)) items.push({ value: p.provider, title: p.provider })
  }
  return items
})
const channel = computed(() => props.channels.find(c => c.id === provider.value))
const previous = computed(() => props.listing.social?.find(p => p.provider === provider.value))
const post = computed(() => previous.value?.state === 'cancelled' ? null : previous.value)
const message = computed(() => {
  if (post.value) return post.value.text
  const fields = { title: props.listing.label, rent: money(props.listing.rent), text: props.text.trim() }
  const template = channel.value?.template || tr('À louer · [[title]] · [[rent]] / mois', 'For rent · [[title]] · [[rent]] / month') + '\n[[text]]'
  return template.replace(/\[\[(title|rent|text)\]\]/g, (_, key) => fields[key]).trim()
})
const canSend = computed(() => channel.value && (!post.value || post.value.state === 'review'))
const invalidDate = computed(() => !!date.value && !(new Date(date.value) > new Date()))
const disabled = computed(() => busy.value || (props.listing.transaction && props.listing.transaction !== 'rent') || props.listing.stage !== 'open' || !message.value ||
  (!post.value && !props.text.trim()) || message.value.length > channel.value?.limit || (channel.value?.image && !photo.value))
watch([provider, previous], () => {
  photo.value = post.value?.photo || ''
  date.value = error.value = ''
  copied.value = false
})
watch(message, () => { copied.value = false })
async function share (native) {
  try {
    if (native) await navigator.share({ text: message.value })
    else {
      await navigator.clipboard.writeText(message.value)
      copied.value = true
    }
  } catch (e) {
    if (e.name !== 'AbortError') error.value = tr('Partage indisponible. Copiez le texte depuis l’aperçu.', 'Sharing unavailable. Copy from the preview.')
  }
}
async function act (action) {
  const cancel = action === 'cancel'
  const prompts = {
    remove: tr('Supprimer définitivement cette publication sur le réseau ?', 'Permanently delete this post on the network?'),
    removed: tr('Confirmer que vous avez déjà retiré cette publication sur le réseau ?', 'Confirm that you already removed this post on the network?'),
    cancel: tr('Annuler sans supprimer une éventuelle publication distante ?', 'Cancel without deleting a possible remote post?'),
    review: tr('Enregistrer ce texte pour validation ?', 'Save for review?')
  }
  const question = prompts[action] || (date.value
    ? tr('Autoriser la publication automatique à la date choisie ?', 'Authorise automatic publishing at the selected time?')
    : tr('Publier ce texte publiquement maintenant ?', 'Publish this text publicly now?'))
  if (!window.confirm([question, provider.value, post.value?.destination || channel.value?.destination, message.value].join('\n'))) return
  busy.value = true
  error.value = ''
  try {
    await api.office(props.hoa, '/agency/social/' + props.listing._id, {
      provider: provider.value, action, revision: previous.value?.revision,
      ...(!cancel && date.value && { due: new Date(date.value).toISOString() }),
      ...(!cancel && !post.value && { destination: channel.value.destination, text: message.value, photo: photo.value || undefined })
    })
    emit('refresh')
  } catch (e) { error.value = e.response?.data?.message || tr('Envoi impossible.', 'Unable to send.') } finally { busy.value = false }
}
</script>

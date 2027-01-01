<template>
  <v-card v-for="channel in networks" :key="channel.id" class="mb-3 pa-4" variant="tonal">
    <strong>{{ channel.name }} · {{ channel.destination }}</strong>
    <p>{{ modes.find(m => m.value === channel.rule.mode)?.title }} {{ channel.rule.time }}</p>
    <v-btn variant="text" :disabled="busy" @click="edit(channel)">{{ tr('Régler la publication', 'Publishing settings') }}</v-btn>
  </v-card>
  <v-dialog :model-value="!!draft" :persistent="busy" max-width="590" @update:model-value="draft = null">
    <v-card v-if="draft && selected" class="pa-5" :title="selected.name + ' · ' + selected.destination">
      <form @submit.prevent="save">
        <p class="mb-3">{{ tr('Les automatismes s’appliquent aux annonces que vous incluez dans le flux principal.', 'Automation applies to listings you include in the main feed.') }}</p>
        <v-select v-model="draft.transaction" :items="[{ value: 'rent', title: tr('Location', 'Rental') }]" :label="tr('Transaction', 'Transaction')" />
        <v-select v-model="draft.mode" :items="modes" :label="tr('Mode de publication', 'Publishing mode')" />
        <v-text-field v-if="draft.mode === 'scheduled'" v-model="draft.time" required type="time" :label="tr('Prochain créneau quotidien', 'Next daily slot') + ' · ' + selected.timeZone" />
        <template v-if="draft.mode !== 'manual'">
          <p v-if="!channels.some(c => c.id === 'listingexport')">{{ tr('Activez Diffusion externe des annonces pour utiliser le flux principal.', 'Enable external listing distribution to use the main feed.') }}</p>
          <v-textarea v-model.trim="draft.template" rows="3" maxlength="700" :label="tr('Modèle pour ce réseau', 'Network template')" :placeholder="selected.template || 'À louer · [[title]] · [[rent]] / mois — [[text]]'" hint="[[title]] · [[rent]] · [[text]]" persistent-hint />
          <v-checkbox v-model="draft.photo" :disabled="selected.image" hide-details :label="tr('Inclure la photo publique', 'Include the public photo')" />
          <v-checkbox v-model="draft.visits" hide-details :label="tr('Ajouter le lien de visite s’il existe', 'Include the viewing link if available')" />
        </template>
        <v-checkbox v-if="selected.removable" v-model="draft.remove" hide-details :label="tr('Supprimer la publication sur le réseau à la clôture de l’annonce', 'Delete the network post when the listing closes')" />
        <p v-else>{{ tr('Le retrait devra être effectué sur le réseau.', 'Remove the post on the network itself.') }}</p>
        <v-alert v-if="error" type="warning">{{ error }}</v-alert>
        <div class="d-flex ga-2 mt-4">
          <v-btn type="submit" :disabled="busy" color="primary">{{ tr('Enregistrer', 'Save') }}</v-btn>
          <v-btn :disabled="busy" @click="draft = null">{{ tr('Annuler', 'Cancel') }}</v-btn>
        </div>
      </form>
    </v-card>
  </v-dialog>
</template>
<script setup>
import { ref, computed, watch } from 'vue'
import { useAgency } from './agency'
const props = defineProps({ channels: Array, busy: Boolean, error: String })
const emit = defineEmits(['save'])
const { tr } = useAgency()
const networks = computed(() => props.channels.filter(c => c.social && !c.manual))
const draft = ref()
const selected = computed(() => networks.value.find(c => c.id === draft.value?.provider))
const modes = [
  { value: 'manual', title: tr('Manuel', 'Manual') },
  { value: 'review', title: tr('Avec validation', 'Review before publishing') },
  { value: 'automatic', title: tr('Automatique', 'Automatic') },
  { value: 'scheduled', title: tr('Planifié', 'Scheduled') }
]
function edit (channel) {
  draft.value = { transaction: 'rent', provider: channel.id, destination: channel.destination,
    photo: false, visits: false, remove: false, ...channel.rule }
}
function save () {
  if (!window.confirm(tr('Appliquer ce réglage et annuler les propositions et programmations automatiques en attente sur ce compte ?', 'Apply this rule and cancel pending automated drafts and schedules on this account?'))) return
  const body = { ...draft.value }
  if (!body.template) delete body.template
  if (body.mode !== 'scheduled') delete body.time
  emit('save', body)
}
watch(() => props.busy, busy => {
  if (!busy && !props.error) draft.value = null
})
</script>

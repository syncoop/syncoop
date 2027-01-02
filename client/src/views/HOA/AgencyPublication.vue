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
        <v-expansion-panels v-if="channels.some(c => c.propertyDetails)">
          <v-expansion-panel :title="tr('Données publiques des portails', 'Public portal details')">
            <v-expansion-panel-text>
              <p class="mb-3">{{ tr('Vérifier que le loyer affiché comprend les charges. Saisir les montants en euros.', 'Check the displayed rent includes charges. Enter amounts in euros.') }}</p>
              <v-text-field v-model.trim="info.city" maxlength="75" :label="tr('Commune', 'City')" />
              <v-text-field v-model.trim="info.province" maxlength="50" :label="tr('Département (Kyero)', 'Province (Kyero)')" />
              <v-text-field v-model.trim="info.postalCode" maxlength="5" :label="tr('Code postal', 'Postcode')" />
              <v-select v-model="info.type" :items="types" :label="tr('Bien', 'Property')" />
              <v-text-field v-model.number="info.area" type="number" min="1" :label="tr('Surface (m²)', 'Area (m²)')" />
              <v-text-field v-model.number="info.rooms" type="number" min="1" :label="tr('Pièces', 'Rooms')" />
              <v-text-field v-model.number="info.charges" type="number" min="0" :label="tr('Charges (€)', 'Charges (€)')" />
              <v-text-field v-model.number="info.fees" type="number" min="0" :label="tr('Honoraires (€)', 'Fees (€)')" />
              <v-select v-model="info.payer" :items="payers" :label="tr('Honoraires à la charge de', 'Fees paid by')" />
              <v-checkbox v-model="info.furnished" hide-details :label="tr('Meublé', 'Furnished')" />
              <v-checkbox v-model="info.included" :label="tr('Honoraires inclus', 'Fees included')" />
              <v-textarea rows="2" v-model.trim="info.photo" :label="tr('Photos HTTPS publiques, une par ligne (10 max.)', 'Public HTTPS photos, one per line (up to 10)')" />
            </v-expansion-panel-text>
          </v-expansion-panel>
        </v-expansion-panels>
        <v-alert v-if="error" type="warning">{{ error }}</v-alert>
        <div v-for="channel in channels.filter(c => !c.all && !c.social)" :key="channel.id" class="d-flex align-center flex-wrap ga-2 my-3">
          <strong>{{ channel.id === 'listingexport' ? tr('Flux principal', 'Main feed') : channel.name }}</strong>
          <span v-if="channel.paused">{{ tr('Suspendu', 'Paused') }}</span>
          <small>{{ channel.global ? tr('Compte global', 'Global account') : tr('Compte agence', 'Agency account') }}</small>
          <v-chip v-if="channel.test" size="small">Test</v-chip>
          <v-btn v-if="channel.kind === 'aiprovider'" :disabled="disabled" @click="send(channel, 'draft')">{{ tr('Proposer un texte', 'Draft text') }}</v-btn>
          <template v-else>
            <v-btn :disabled="disabled || channel.paused || (channel.propertyDetails && !ready)" @click="send(channel, 'publish')">{{ published(channel) ? tr('Mettre à jour', 'Update') : channel.exportFeed ? tr('Inclure dans le flux', 'Include in feed') : tr('Publier', 'Publish') }}</v-btn>
            <v-btn v-if="published(channel)" :disabled="busy || (channel.paused && !channel.exportFeed)" @click="send(channel, 'withdraw')">{{ tr('Retirer', 'Withdraw') }}</v-btn>
          </template>
        </div>
        <AgencySocial v-if="channels.some(c => c.social) || listing.social?.length" :hoa="hoa" :listing="listing" :channels="channels.filter(c => c.social)" :text="text" @refresh="emit('refresh')" />
      </v-card-text>
      <v-card-actions><v-btn :disabled="busy" @click="open = false">{{ tr('Fermer', 'Close') }}</v-btn></v-card-actions>
    </v-card>
  </v-dialog>
</template>
<script setup>
import AgencySocial from './AgencySocial.vue'
import { ref, computed } from 'vue'
import api from '@/services/HOAService'
import { useAgency } from './agency'
const props = defineProps({ hoa: String, listing: Object, channels: Array })
const emit = defineEmits(['refresh'])
const { tr, money, label } = useAgency()
const open = ref(false)
const busy = ref(false)
const text = ref('')
const error = ref('')
const info = ref({ furnished: false, included: false })
const types = [{ value: 'house', title: tr('Maison', 'House') }, { value: 'apartment', title: tr('Appartement', 'Apartment') }]
const payers = [tr('Bailleur', 'Owner'), tr('Locataire', 'Tenant'), tr('Les deux', 'Both')].map((title, value) => ({ title, value }))
const ready = computed(() => ['city', 'postalCode', 'type', 'area', 'rooms', 'fees', 'charges', 'payer'].every(k => info.value[k] != null && info.value[k] !== ''))
const disabled = computed(() => busy.value || !text.value.trim() || props.listing.stage !== 'open')
const published = channel => props.listing.publications?.findLast(e => e.provider === channel.id)?.published
async function send (channel, action) {
  const prompt = { draft: tr('Transmettre à', 'Send to'), publish: tr('Publier sur', 'Publish on'), withdraw: tr('Retirer de', 'Withdraw from') }
  if (channel.exportFeed && channel.shared) prompt.publish = tr('Rendre visible sur le lien actif de', 'Make visible on the active URL for')
  else if (channel.exportFeed) prompt.publish = tr('Inclure dans le flux local de', 'Include in local feed for')
  const mirrors = channel.id === 'listingexport'
    ? props.channels.filter(c => c.all || (c.social && !c.manual && c.rule.mode !== 'manual')).map(c => [c.name, c.destination].filter(Boolean).join(' · '))
    : []
  const notice = channel.id === 'listingexport' && action === 'publish' && props.channels.some(c => c.social && c.rule.mode !== 'manual')
    ? tr('Les règles des réseaux sociaux seront appliquées, y compris les publications automatiques.', 'Social rules will be applied, including automatic publishing.') : ''
  if (!window.confirm([prompt[action] + ' ' + [channel.name, ...mirrors].join(', ') + ' ?', notice].filter(Boolean).join('\n'))) return
  busy.value = true
  error.value = ''
  try {
    const { charges, fees, photo, province, ...fields } = info.value
    const property = action === 'publish' && channel.propertyDetails
      ? { ...fields, charges: Math.round(charges * 100), fees: Math.round(fees * 100), ...(photo && { photos: photo.split('\n').map(s => s.trim()).filter(Boolean) }), ...(province && { province }) }
      : undefined
    const result = await api.agencyPublication(props.hoa, props.listing._id, {
      transaction: 'rent', provider: channel.id, global: channel.global, test: channel.test, action, text: text.value, property
    })
    if (result.draft) text.value = result.draft
    else emit('refresh')
  } catch (e) {
    error.value = e.response?.data?.message || label('error')
  } finally { busy.value = false }
}
</script>

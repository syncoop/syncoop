<template>
  <div class="d-flex flex-wrap align-center justify-space-between mb-3">
    <strong>{{ tr('Diffusion externe des annonces', 'External listing distribution') }}</strong>
    <v-btn :disabled="busy" prepend-icon="mdi-plus" @click="draft = { mode: 'pull', adapter: 'generic', all: false }">{{ tr('Ajouter une destination', 'Add destination') }}</v-btn>
  </div>
  <v-dialog :model-value="!!draft" max-width="550" :persistent="busy" @update:model-value="draft = null">
    <v-card v-if="draft" class="pa-5" :title="tr('Nouvelle destination · Location', 'New destination · Rental')">
      <form @submit.prevent="create">
        <v-text-field v-model.trim="draft.name" required maxlength="80" :label="tr('Nom de la destination', 'Destination name')" />
        <v-select v-model="draft.mode" :items="modes" :label="tr('Mode de diffusion', 'Distribution method')" />
        <template v-if="draft.mode === 'push'">
          <v-text-field v-model.trim="draft.url" type="url" required label="URL HTTPS" />
          <v-text-field v-model.trim="draft.key" type="password" required autocomplete="new-password" :label="tr('Clé API', 'API key')" />
          <p>{{ tr('Syncoop envoie chaque annonce en JSON à cette API. La création vérifie la connexion. Chaque envoi sera à confirmer.', 'Syncoop sends individual listings to this API as JSON. Creation checks the connection. Confirm each delivery separately.') }}</p>
        </template>
        <template v-else>
          <p>{{ tr('Votre intégrateur consulte une URL privée. Vous choisissez les annonces accessibles.', 'Your integrator reads a private URL. You choose which listings to share.') }}</p>
          <v-select v-model="draft.adapter" :items="adapters.slice(0, 3)" :label="tr('Format du flux', 'Feed format')" />
          <v-text-field v-if="draft.adapter !== 'generic'" v-model.trim="draft.account" required maxlength="15" pattern="[a-z0-9_\-]{1,15}" :label="tr('Identifiant agence du portail', 'Portal agency ID')" />
          <v-radio-group v-model="draft.all">
            <v-radio :value="false" :label="tr('Sélection individuelle', 'Select individually')" />
            <v-radio :value="true" :label="tr('Toutes les annonces du flux principal, actuelles et futures', 'All current and future main feed listings')" />
          </v-radio-group>
        </template>
        <v-alert v-if="error" type="warning">{{ error }}</v-alert>
        <v-btn type="submit" :disabled="busy" color="primary">{{ tr('Créer', 'Create') }}</v-btn>
        <v-btn variant="text" :disabled="busy" @click="draft = null">{{ tr('Annuler', 'Cancel') }}</v-btn>
      </form>
    </v-card>
  </v-dialog>
  <v-card v-for="feed in data.channels.filter(c => c.kind === 'listingfeed' && !c.social)" :key="feed.id" variant="tonal" class="pa-3 mb-2">
    <strong>{{ feed.id === 'listingexport' ? tr('Flux principal', 'Main feed') : feed.name }} · {{ feedCount(feed) }}</strong>
    <v-chip size="small" class="ml-2">{{ feed.paused ? tr('Suspendu', 'Paused') : feed.shared || !feed.exportFeed ? tr('Actif', 'Active') : tr('Non partagé', 'Not shared') }}</v-chip>
    <span v-if="feed.adapter" class="ml-2">{{ adapters.find(a => a.value === feed.adapter)?.title }}</span>
    <p v-if="feed.all">{{ tr('Reprend toutes les annonces du flux principal.', 'Includes all main feed listings.') }}</p>
    <p v-if="feed.lastSuccess">{{ feed.exportFeed ? tr('Dernière lecture', 'Last read') : tr('Dernier envoi', 'Last delivery') }} · {{ new Date(feed.lastSuccess).toLocaleString() }}</p>
    <p v-if="feed.lastError" class="text-error">{{ tr('Dernier échec', 'Last failure') }} · {{ new Date(feed.lastError).toLocaleString() }} {{ feed.errorCode }}</p>
    <v-btn :disabled="busy" @click="leads(feed, true)">{{ feed.leads ? tr('Renouveler la clé des prospects', 'Rotate lead key') : tr('Recevoir les prospects', 'Receive leads') }}</v-btn>
    <v-btn v-if="feed.leads" :disabled="busy" @click="leads(feed, false)">{{ tr('Révoquer la clé', 'Revoke key') }}</v-btn>
    <v-textarea v-if="keys[feed.id]" readonly :model-value="keys[feed.id]" />
    <template v-if="feed.exportFeed">
      <p v-if="feed.localFeed">{{ tr('Seules les annonces sélectionnées de cette organisation sont partagées. Vérifiez le format Syncoop avec votre intégrateur.', 'Only selected listings from this organisation are shared. Check the Syncoop format with your integrator.') }}</p>
      <v-radio-group v-if="feed.formats?.length > 1" inline hide-details :model-value="feedFormat(feed)" :disabled="busy" @update:model-value="formats[feed.id] = $event">
        <v-radio v-for="format in feed.formats" :key="format" :label="format.toUpperCase()" :value="format" />
      </v-radio-group>
      <div class="d-flex flex-wrap ga-2 my-2">
        <v-btn color="primary" :disabled="busy || feed.paused || (!feed.localFeed && !feedCount(feed))" @click="execute(() => shareFeed(feed))">
          {{ feed.shared ? tr('Remplacer le lien', 'Rotate link') : tr('Générer mon flux', 'Generate my feed') }}
        </v-btn>
        <v-btn :disabled="busy || feed.paused || !feedCount(feed)" @click="execute(() => downloadFeed(feed))">{{ tr('Exporter le flux complet', 'Export full feed') }}</v-btn>
        <v-btn v-if="feed.shared" :disabled="busy" @click="execute(() => shareFeed(feed, true))">{{ tr('Révoquer le lien', 'Revoke link') }}</v-btn>
      </div>
      <p v-if="feed.shared && !feed.paused">{{ feed.sharedFormat.toUpperCase() }} · {{ tr('Lien actif. Les modifications du flux sont accessibles immédiatement.', 'Live URL. Feed updates are visible immediately.') }}</p>
      <p v-if="feed.shared && feed.sharedFormat !== feedFormat(feed)">{{ tr('Remplacez le lien pour changer le format partagé.', 'Rotate the link to change the shared format.') }}</p>
      <v-text-field v-if="feed.shared && urls[feed.id]" readonly :model-value="urls[feed.id]" :label="tr('Copier maintenant et transmettre uniquement à l’intégrateur', 'Copy now and share only with the integrator')" @focus="$event.target.select()" />
    </template>
    <v-btn variant="text" :disabled="busy" @click="manage(feed, feed.paused ? 'resume' : 'pause')">{{ feed.paused ? tr('Reprendre', 'Resume') : tr('Suspendre', 'Pause') }}</v-btn>
    <v-btn v-if="feed.managed" variant="text" :disabled="busy" @click="manage(feed, 'remove')">{{ tr('Supprimer', 'Remove') }}</v-btn>
  </v-card>
</template>

<script setup>
import { ref } from 'vue'
import api from '@/services/HOAService'
import { downloadFile } from './officeText'
import { useAgency } from './agency'

const props = defineProps({ hoa: String, data: Object, busy: Boolean, error: String })
const emit = defineEmits(['execute'])
const execute = fn => emit('execute', fn)
const { tr } = useAgency()
const modes = [
  { value: 'pull', title: tr('Flux à récupérer (XML / JSON)', 'Feed to fetch (XML / JSON)') },
  { value: 'push', title: tr('Publication directe (API HTTPS)', 'Direct publishing (HTTPS API)') }
]
const adapters = [
  { value: 'generic', title: 'Syncoop · XML / JSON' },
  { value: 'kyero', title: 'Kyero · XML' },
  { value: 'greenacres', title: 'Green-Acres · XML' },
  { value: 'listingjson', title: modes[1].title }
]
const keys = ref({})
function leads (feed, enable) {
  if (!window.confirm(tr('Invalider la clé précédente ?', 'Invalidate previous key?'))) return
  execute(async () => {
    const { token } = await api.leadKey(props.hoa, feed.id, enable)
    keys.value[feed.id] = token && 'POST ' + api.leadUrl() + '\nAuthorization: Bearer ' + token + '\nJSON · reference, externalId, email, name, message'
  })
}
const draft = ref()
function create () {
  const { name, mode, account, all, url, key } = draft.value
  const adapter = mode === 'push' ? 'listingjson' : draft.value.adapter
  const settings = adapter === 'listingjson' ? { url, key } : { all, ...(adapter !== 'generic' && { account }) }
  execute(async () => {
    await api.agencyDestination(props.hoa, { action: 'create', name, adapter, ...settings })
    draft.value = null
  })
}
function manage (feed, action) {
  const prompt = {
    pause: tr('Suspendre la diffusion ?', 'Pause distribution?'),
    resume: tr('Reprendre la diffusion sur le même lien ou compte ?', 'Resume distribution on the same link or account?'),
    remove: tr('Supprimer la destination et révoquer son lien ?', 'Remove the destination and revoke its link?')
  }
  if (window.confirm(feed.name + ' · ' + prompt[action])) {
    execute(() => api.agencyDestination(props.hoa, { action, provider: feed.id }))
  }
}
const urls = ref({})
const formats = ref({})
const feedFormat = feed => formats.value[feed.id] || feed.sharedFormat || 'xml'
const feedCount = feed => props.data.rows.filter(r => r.kind === 'listing' && r.publications?.findLast(e => e.provider === (feed.all ? 'listingexport' : feed.id))?.published).length
async function shareFeed (feed, revoke = false) {
  const action = revoke ? tr('Révoquer le lien ?', 'Revoke link?') : tr('Créer une URL donnant accès à toutes les annonces sélectionnées, actuelles et futures ? Le lien précédent expirera. Un import peut retirer les annonces absentes.', 'Share all selected listings, including future updates? The previous link will expire. Import may remove missing listings.')
  if (!window.confirm(feed.name + ' · ' + action)) return
  const owner = props.hoa
  const result = await api.agencyShare(owner, feed.id, revoke ? { revoke } : { share: true, format: feedFormat(feed) })
  if (owner !== props.hoa) return
  urls.value[feed.id] = result
}
async function downloadFeed (feed) {
  const count = feedCount(feed)
  if (!count || !window.confirm(feed.name + ' · ' + count + ' · ' + tr('Toutes les annonces sélectionnées du compte, sans filtre. Un import peut retirer les annonces absentes. Vérifiez le fichier avant transfert.', 'All selected listings, ignoring filters. Import may remove missing listings. Review before uploading.'))) return
  const format = feedFormat(feed)
  downloadFile(await api.agencyFeed(props.hoa, feed.id, format), feed.id + '.' + format)
}
</script>

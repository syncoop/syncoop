<template>
  <div v-if="site">
    <div class="d-flex flex-wrap align-center ga-3 mb-4">
      <v-chip :color="published ? 'success' : undefined">{{ published ? tr('En ligne', 'Online') : tr('Hors ligne', 'Offline') }}</v-chip>
      <a v-if="published" :href="url" target="_blank" rel="noopener" class="text-break">{{ url }}</a>
      <v-btn v-if="published" :disabled="busy || !office.write" @click="save({ disable: true })">{{ tr('Désactiver la vitrine', 'Disable website') }}</v-btn>
    </div>
    <p class="mb-4">{{ tr('La vitrine est publique. Seules les fiches choisies ci-dessous y apparaissent. Les flux partenaires restent indépendants.', 'The website is public. Only selected properties appear here. Partner feeds are managed separately.') }}</p>
    <form @submit.prevent="save({ site: clean(site) })">
      <v-row density="compact">
        <v-col cols="12" md="6"><v-text-field v-model.trim="site.name" required maxlength="100" :label="tr('Nom public de l’agence', 'Public agency name')" /></v-col>
        <v-col cols="12" md="6"><v-text-field v-model.trim="site.slug" required :readonly="!!url" pattern="[a-z0-9]+(-[a-z0-9]+)*" minlength="3" maxlength="60" prefix="/agence/" :label="tr('Adresse permanente', 'Permanent address')" :hint="tr('Lettres minuscules, chiffres et tirets', 'Lowercase letters, digits and hyphens')" persistent-hint /></v-col>
        <v-col cols="12" md="6"><v-text-field v-model.trim="site.email" type="email" required :label="tr('E-mail public', 'Public email')" /></v-col>
        <v-col cols="12" md="6"><v-text-field v-model.trim="site.phone" type="tel" maxlength="30" :label="tr('Téléphone public', 'Public phone')" /></v-col>
      </v-row>
      <v-textarea v-model.trim="site.intro" rows="2" maxlength="700" :label="tr('Présentation', 'Introduction')" />
      <details v-if="services.length" class="mb-4">
        <summary class="cursor-pointer mb-2">{{ tr('Personnaliser les pages de services', 'Customise service pages') }}</summary>
        <v-textarea v-for="service in services" :key="service.key" v-model.trim="site[service.key]" rows="3" maxlength="1800"
          :label="service.label" :placeholder="service.intro" persistent-placeholder />
      </details>
      <v-textarea v-model.trim="site.team" rows="2" maxlength="2500" :label="tr('Équipe et mandataires · présentation publique facultative', 'Team and agents · optional public presentation')" />
      <v-textarea v-model.trim="site.fees" rows="2" maxlength="2500" :label="tr('Barème des honoraires', 'Fee schedule')" />
      <v-checkbox v-for="format in (catalogues ? ['rss', 'atom'] : [])" :key="format" v-model="site[format]" :label="tr('Publier les annonces du site en ', 'Publish website listings as ') + format.toUpperCase()" hide-details />
      <v-checkbox v-if="catalogues" v-model="site.alerts" :label="tr('Proposer les alertes par e-mail sur les recherches', 'Offer email alerts on property searches')" hide-details />
      <v-textarea v-model.trim="site.legal" rows="2" maxlength="2500" :label="tr('Mentions légales et informations professionnelles', 'Legal and professional information')" />
      <div class="d-flex flex-wrap ga-4 align-center mb-3">
        <label>{{ tr('Couleur', 'Colour') }} <input type="color" v-model="site.color"></label>
        <SiteImage v-model="site.logo" label="Logo" />
      </div>
      <v-checkbox name="site-enabled" v-model="site.enabled" :label="tr('Activer le site vitrine de cette agence', 'Enable this agency website')" hide-details />
      <v-btn type="submit" class="my-3" color="primary" :disabled="busy || !office.write">{{ tr('Enregistrer la vitrine', 'Save website') }}</v-btn>
    </form>
    <v-divider class="my-4" />
    <template v-if="url && catalogues">
      <h5 class="text-title-medium">{{ tr('Annonces de la vitrine', 'Website listings') }}</h5>
      <p>{{ tr('Choisissez une location ouverte ou une vente sous mandat disponible. Le prix provient du dossier.', 'Select an open rental or an available sale under mandate. Prices come from the file.') }}</p>
      <v-autocomplete class="mt-3" :items="options" item-value="_id" item-title="caption" :model-value="record" @update:model-value="edit" :label="tr('Bien à présenter', 'Property to feature')" clearable />
      <form v-if="draft" @submit.prevent="save({ record, advert: clean(draft) })">
        <v-text-field v-model.trim="draft.title" required maxlength="120" :label="tr('Titre public', 'Public title')" />
        <v-text-field v-model.trim="draft.city" required maxlength="100" :label="tr('Ville', 'City')" />
        <v-row density="compact">
          <v-col><v-text-field v-model.number="draft.area" type="number" step="any" min="0.01" label="Surface (m²)" /></v-col>
          <v-col><v-text-field v-model.number="draft.rooms" type="number" min="1" :label="tr('Pièces', 'Rooms')" /></v-col>
        </v-row>
        <v-textarea v-model.trim="draft.description" required maxlength="3500" :label="tr('Description publique', 'Public description')" />
        <SiteImage v-model="draft.photo" label="Photo" />
        <template v-if="draft.transaction === 'rent'">
          <v-checkbox v-model="draft.visits" hide-details :label="tr('Afficher les visites publiques si activées', 'Show public viewings when enabled')" />
          <v-checkbox v-model="draft.applications" hide-details :label="tr('Afficher les candidatures publiques si activées', 'Show public applications when enabled')" />
        </template>
        <v-btn class="my-3" type="submit" color="primary" :disabled="busy || !office.write">{{ tr('Ajouter ou actualiser la fiche', 'Add or update listing') }}</v-btn>
      </form>
      <div v-for="card in selected" :key="card.record" class="my-2 d-flex flex-wrap align-center ga-2">
        <strong>{{ card.advert.title }}</strong>
        <span>{{ card.advert.city }} · {{ price(card.advert) }}</span>
        <v-btn v-if="options.some(o => o._id === card.record)" size="small" variant="text" @click="edit(card.record)">{{ tr('Modifier', 'Edit') }}</v-btn>
        <span v-else>{{ tr('Indisponible', 'Unavailable') }}</span>
        <v-btn size="small" variant="text" :disabled="busy || !office.write" @click="save({ record: card.record, remove: true })">{{ tr('Retirer', 'Remove') }}</v-btn>
      </div>
    </template>
  </div>
  <v-alert v-if="error" type="warning">{{ error }}</v-alert>
  <v-snackbar v-model="saved">{{ tr('Vitrine enregistrée', 'Website saved') }}</v-snackbar>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import api from '@/services/HOAService'
import { clean, useOfficeText } from './officeText'
import SiteImage from './SiteImage.vue'

const props = defineProps({ hoa: String, office: Object })
const { tr, euro } = useOfficeText()
const site = ref()
const published = ref(false)
const url = ref('')
const options = ref([])
const selected = ref([])
const services = ref([])
const catalogues = props.office.agency.activities.some(a => ['letting', 'sales'].includes(a))
const record = ref()
const draft = ref()
const busy = ref(false)
const error = ref('')
const saved = ref(false)
const price = a => euro(a.price / 100) + (a.transaction === 'rent' ? tr(' / mois', ' / month') : '')
function edit (key) {
  record.value = key
  const row = options.value.find(r => r._id === key)
  draft.value = row && { city: row.home?.city, area: row.home?.area, rooms: row.home?.rooms,
    ...selected.value.find(c => c.record === key)?.advert, transaction: row.transaction, price: row.price }
}
async function save (body) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const result = await api.office(props.hoa, '/site', body)
    site.value = result.site || { enabled: false, name: props.office.agency.brand, color: '#315840' }
    published.value = site.value.enabled
    url.value = result.url
    selected.value = result.selected
    services.value = result.services
    if (body) saved.value = true
    edit(null)
    if (!catalogues) return
    const { rows } = await api.agency(props.hoa)
    options.value = rows.filter(r => (r.kind === 'listing' && r.stage === 'open') || r.saleAvailable).map(r => {
      const rental = r.kind === 'listing'
      const item = { _id: r._id, home: r.home, transaction: rental ? 'rent' : 'sale', price: rental ? r.rent : r.amount }
      return { ...item, caption: [rental ? tr('Location', 'Rental') : tr('Vente', 'Sale'), r.label, price(item)].join(' · ') }
    })
  } catch (e) { error.value = e.response?.data?.message || tr('Vérifiez les données de la vitrine.', 'Check the website settings.') }
  finally { busy.value = false }
}
onMounted(() => save())
</script>

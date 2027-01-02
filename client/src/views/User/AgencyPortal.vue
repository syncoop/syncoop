<template>
  <div class="my-4">
    <v-btn variant="text" prepend-icon="mdi-account-key-outline" @click="join = !join">{{ tr('Rejoindre mon agence', 'Join my agency') }}</v-btn>
    <v-alert v-if="error" type="warning">{{ tr('Accès indisponible ou code expiré.', 'Access unavailable or code expired.') }}</v-alert>
    <form v-if="join" @submit.prevent="send({ token })">
      <v-text-field v-model.trim="token" autocomplete="off" required :label="tr('Code personnel de l’agence', 'Agency invitation code')" />
      <v-btn type="submit" :disabled="busy">{{ token.startsWith('team-') ? tr('Rejoindre l’équipe', 'Join the team') : tr('Activer', 'Activate') }}</v-btn>
    </form>
    <v-card v-for="card in cards" :key="card.contact" class="my-4 pa-4" variant="outlined" :style="{ borderTopColor: card.color, borderTopWidth: '4px' }">
      <h3>{{ card.brand }}</h3>
      <p>{{ card.email }}</p>
      <v-text-field v-if="card.rows.some(r => r.kind === 'mandate')" v-model="months[card.contact]" type="month" :max="today().slice(0, 7)" clearable
        :label="tr('Mois du PDF (vide pour tout)', 'PDF month (blank for all)')" density="compact" hide-details />
      <v-list max-height="360">
        <v-list-item v-for="row in card.rows" :key="row._id" :title="[row.label || name(row.kind), when(row.date || row.at), row.time, row.duration && row.duration + ' min', name(row.stage)].filter(Boolean).join(' · ')" :subtitle="row.note">
          <AgencyDocuments v-if="row.application" :record="row" />
          <template v-if="row.kind === 'viewing' && ['scheduled', 'confirmed'].includes(row.stage)">
            <v-btn v-if="!card.personal && row.stage === 'scheduled'" :disabled="busy" @click="visit(card, row, 'confirmed')">{{ tr('Confirmer la visite', 'Confirm viewing') }}</v-btn>
            <v-btn :disabled="busy" @click="visit(card, row, 'cancelled')">{{ tr('Annuler la visite', 'Cancel viewing') }}</v-btn>
          </template>
          <template v-if="row.requestFile">
            <v-chip v-if="row.upload">{{ tr('Justificatif reçu', 'Document received') }}</v-chip>
            <form v-else @submit.prevent="upload($event, card.contact, row._id)">
              <input name="file" type="file" accept="application/pdf,image/jpeg,image/png" required />
              <v-btn type="submit" :disabled="busy">{{ tr('Déposer le justificatif', 'Upload document') }}</v-btn>
            </form>
          </template>
          <v-btn v-if="row.report" variant="text" @click="run(() => statement({ _id: row.report, label: row.label }, null, row.month))">{{ tr('Compte rendu PDF', 'PDF statement') }}</v-btn>
          <template v-if="row.kind === 'tenant'">
            <p>{{ tr('Reste dû', 'Balance due') }} {{ euro(row.remaining) }} · {{ tr('Dépôt versé', 'Deposit paid') }} {{ euro(row.depositpaid) }}</p>
            <v-btn v-for="receipt in row.receipts" :key="receipt._id" variant="text" @click="run(() => statement(receipt))">{{ tr('Quittance', 'Receipt') }} {{ receipt.label }}</v-btn>
          </template>
          <p v-if="row.available !== undefined">{{ name('available') }} {{ money(row.available) }} · {{ name('pending') }} {{ money(row.pending) }}</p>
          <template #append>
            <v-btn v-if="row.kind === 'mandate'" variant="tonal" @click="run(() => statement(row, null, months[card.contact]))">{{ tr('Compte rendu PDF', 'PDF statement') }}</v-btn>
            <v-icon v-if="row.kind === 'message'">{{ row.incoming ? 'mdi-arrow-up' : 'mdi-arrow-down' }}</v-icon>
          </template>
        </v-list-item>
      </v-list>
      <v-btn v-if="!card.personal" variant="tonal" @click="draft = { contact: card.contact }">{{ tr('Écrire à l’agence', 'Contact agency') }}</v-btn>
      <form v-if="draft?.contact === card.contact" class="mt-3" @submit.prevent="send(draft)">
        <v-text-field v-model.trim="draft.label" required maxlength="160" :label="tr('Objet', 'Subject')" />
        <v-textarea v-model.trim="draft.note" required maxlength="3000" label="Message" />
        <v-btn type="submit" :disabled="busy">{{ tr('Envoyer', 'Send') }}</v-btn>
      </form>
    </v-card>
  </div>
</template>
<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import AgencyDocuments from '../HOA/AgencyDocuments.vue'
import api from '@/services/HOAService'
import { useAgency, statement } from '../HOA/agency'
import { today } from '../HOA/officeText'
const { tr, name, when, euro, money } = useAgency()
const router = useRouter()
const months = ref({})
const cards = ref([])
const join = ref(false)
const draft = ref()
const token = ref('')
const error = ref(false)
const busy = ref(false)
async function run (fn) {
  busy.value = true
  error.value = false
  try { await fn() } catch { error.value = true } finally { busy.value = false }
}
async function load () {
  cards.value = await api.agencyPortal()
}
function visit (card, row, stage) {
  if (window.confirm([name(stage), when(row.date), row.time].join(' · '))) send(card.personal ? { cancelBooking: row._id } : { contact: card.contact, viewing: row._id, stage })
}
function upload (event, contact, request) {
  const data = new FormData(event.currentTarget)
  data.append('contact', contact)
  data.append('request', request)
  send(data)
}
function send (data) {
  run(async () => {
    if (data.token?.startsWith('team-')) {
      const { organisation } = await api.joinTeam(data.token)
      return router.push({ name: 'HOA Office', params: { hoaid: organisation }, query: { section: 'commercial' } })
    }
    await api.agencyPortal(data)
    draft.value = null
    join.value = false
    token.value = ''
    await load()
  })
}
onMounted(() => run(load))
</script>

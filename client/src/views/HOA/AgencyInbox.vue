<template>
  <v-tabs v-model="tab" class="mb-3" show-arrows>
    <v-tab v-if="office.write || office.example" value="site">{{ tr('Vitrine', 'Website') }}</v-tab>
    <v-tab v-if="!office.example" value="messages">{{ tr('Tous les biens', 'All properties') }}</v-tab>
    <v-tab value="portal">{{ tr('Portail client', 'Client portal') }}</v-tab>
  </v-tabs>
  <template v-if="tab === 'messages'">
    <p class="mb-4">{{ tr('Messages collectifs et échanges privés auxquels vous participez.', 'Group messages and private conversations you participate in.') }}</p>
    <Message v-if="selected" :condo="selected.condo" :thread="selected.thread" :property="selected.property" @back="selected = null" />
    <Messages v-else :fetch-page="conversations" :properties="office.entities" @select="selected = $event" />
  </template>
  <template v-else>
    <form class="d-flex flex-wrap ga-2 my-3" @submit.prevent="load()">
      <v-text-field v-model="search" density="compact" hide-details clearable :label="tr('Contact ou message', 'Contact or message')" />
      <v-select v-if="website" v-model="state" :items="states" clearable density="compact" hide-details :label="tr('Statut', 'Status')" />
      <v-select v-if="website && office.owner" v-model="person" :items="members" item-title="name" item-value="id" density="compact" hide-details clearable :label="tr('Responsable', 'Assignee')" />
      <v-select v-if="!website" v-model="property" :items="office.entities" item-title="name" item-value="id" density="compact" hide-details clearable :label="tr('Bien', 'Property')" />
      <v-btn type="submit" :disabled="busy" prepend-icon="mdi-magnify">{{ tr('Rechercher', 'Search') }}</v-btn>
    </form>
    <p v-if="website" class="mb-3">{{ tr('Coordonnées déclarées par les visiteurs, à vérifier avant de répondre.', 'Check visitor contact details before replying.') }}</p>
    <v-alert v-if="error" type="error">{{ label('error') }}</v-alert>
    <v-progress-linear v-if="busy" indeterminate />
    <p v-else-if="!rows.length">{{ tr('Aucun message', 'No messages') }}</p>
    <v-card v-for="row in rows" :key="row._id" class="pa-4 mb-3 text-break" variant="outlined">
      <small>{{ $datetime(row.created) }} · {{ row.name }} · {{ row.email }} {{ row.phone }}</small>
      <h3>{{ row.subject }}</h3>
      <p v-if="row.project">{{ Object.values(row.project).join(' · ') }}</p>
      <p class="my-3" style="white-space: pre-wrap">{{ row.text }}</p>
      <div v-for="(item, i) in row.history" :key="i" class="border-s-md ps-3 mb-3">
        <small>{{ item.incoming ? row.name : tr('Agence', 'Agency') }} · {{ $datetime(item.at) }} {{ item.file }}</small>
        <p style="white-space: pre-wrap">{{ item.text }}</p>
        <v-btn v-if="item.document" :to="'/condominium/' + row.condo + '/document/' + item.document">{{ tr('Justificatif', 'Attachment') }}</v-btn>
      </div>
      <div v-if="website" class="d-flex flex-wrap ga-2 mb-3">
        <v-select :readonly="office.example" :model-value="row.state || 'unread'" :items="states" hide-details density="compact" :disabled="busy" :label="tr('Statut', 'Status')" @update:model-value="change(row, { state: $event })" />
        <v-select v-if="office.owner" :model-value="row.person" :items="members" item-title="name" item-value="id" clearable hide-details density="compact" :disabled="busy" :label="tr('Affecter à', 'Assign to')" @update:model-value="change(row, { person: $event || '' })" />
        <v-btn v-if="office.owner" variant="text" color="error" :disabled="busy" @click="remove(row)">{{ tr('Supprimer', 'Delete') }}</v-btn>
      </div>
      <div v-if="website && office.owner && !row.converted && office.agency.activities.some(a => a !== 'syndic')" class="d-flex flex-wrap ga-2 mb-3">
        <v-select v-model="row.entity" :items="office.entities" item-title="name" item-value="id" hide-details density="compact" :label="tr('Dossier du prospect', 'Prospect property')" />
        <v-btn :disabled="!row.entity || busy" @click="change(row, { condo: row.entity })">{{ tr('Créer le prospect', 'Create lead') }}</v-btn>
      </div>
      <v-chip v-if="row.converted">{{ tr('Prospect créé', 'Lead created') }}</v-chip>
      <v-btn v-if="office.write && active !== row._id" variant="tonal" prepend-icon="mdi-reply" @click="active = row._id">{{ website ? tr('Répondre par e-mail', 'Reply by email') : tr('Répondre sur le portail', 'Reply on the portal') }}</v-btn>
      <form v-if="active === row._id" class="mt-3" @submit.prevent="reply(row)">
        <v-textarea v-model.trim="row.draft" required maxlength="3000" rows="3" :label="tr('Réponse', 'Reply')" />
        <v-file-input v-if="website" v-model="row.file" accept="image/jpeg,application/pdf" :label="tr('Pièce jointe PDF ou JPEG', 'PDF or JPEG attachment')" />
        <v-checkbox v-else v-model="row.request" :label="tr('Demander un justificatif', 'Request a document')" />
        <v-btn color="primary" type="submit" :disabled="busy || !row.draft">{{ tr('Envoyer', 'Send') }}</v-btn>
      </form>
    </v-card>
    <v-btn v-if="more" :disabled="busy" @click="load(true)">{{ tr('Messages précédents', 'Older messages') }}</v-btn>
  </template>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import Messages from '@/components/Messages.vue'
import Message from '@/components/Message.vue'
import api from '@/services/HOAService'
import { useOfficeText } from './officeText'

const props = defineProps({ hoa: String, office: Object })
const { tr, label } = useOfficeText()
const tab = ref(props.office.write || props.office.example ? 'site' : 'messages')
const website = computed(() => tab.value === 'site')
const selected = ref()
const rows = ref([])
const search = ref('')
const state = ref()
const person = ref()
const property = ref()
const active = ref()
const more = ref(false)
const busy = ref(false)
const error = ref(false)
const states = ['unread', 'read', 'done', 'archived'].map((value, i) => ({ value, title: tr(
  ['Non lu', 'Lu', 'Traité', 'Archivé'][i], ['Unread', 'Read', 'Done', 'Archived'][i]) }))
const members = computed(() => props.office.members.filter(m => !m.owner && !m.accountant &&
  !props.office.profiles?.some(p => p.user === m.id && p.job !== 'standard')))
let request = 0

function conversations (before, filters) {
  return api.office(props.hoa, '/messages?' + new URLSearchParams({ threads: true, ...filters, ...(before && { before }) }))
}
async function portal (change) {
  if (change) await api.agency(props.hoa, [change])
  const { rows } = await api.agency(props.hoa)
  const contacts = new Map(rows.filter(r => r.kind === 'contact').map(r => [r._id, r]))
  const threads = new Map()
  for (const r of rows.filter(r => r.kind === 'message' && (!property.value || property.value === r.condo)).sort((a, b) => a.at.localeCompare(b.at))) {
    const contact = contacts.get(r.contact)
    if (!contact) continue
    if (!threads.has(r.contact)) threads.set(r.contact, { _id: r.contact, condo: r.condo, name: contact.label, email: contact.email,
      subject: props.office.entities.find(e => e.id === r.condo)?.name, history: [] })
    const thread = threads.get(r.contact)
    thread.created = r.at
    thread.history.push({ text: r.label + ' · ' + (r.note || ''), at: r.at, incoming: r.incoming, document: r.upload?.document })
  }
  return [...threads.values()].filter(r => [r.name, r.email, ...r.history.map(h => h.text)].join(' ').toLowerCase().includes((search.value || '').toLowerCase()))
    .sort((a, b) => b.created.localeCompare(a.created))
}
async function load (append = false, change) {
  const attempt = ++request
  const query = new URLSearchParams({ q: search.value || '', state: state.value || '', person: person.value || '' })
  if (append) query.set('before', rows.value.at(-1)._id)
  busy.value = true
  error.value = false
  try {
    const examples = props.office.enquiries?.filter(row => (!state.value || row.state === state.value) &&
      [row.text, row.email, row.subject, row.name].join(' ').toLowerCase().includes((search.value || '').toLowerCase()))
    const page = website.value ? examples || await api.office(props.hoa, '/site/messages?' + query, change) : await portal(change)
    if (attempt !== request) return
    rows.value = append ? [...rows.value, ...page] : page
    more.value = website.value && page.length === 30
    active.value = null
  } catch {
    if (attempt === request) error.value = true
  } finally {
    if (attempt === request) busy.value = false
  }
}
function change (row, fields) {
  return load(false, { key: row._id, ...fields })
}
function reply (row) {
  if (!website.value) return load(false, { kind: 'message', data: { condo: row.condo, contact: row._id,
    label: tr('Réponse de l’agence', 'Agency reply'), note: row.draft, requestFile: !!row.request } })
  const data = new FormData()
  data.append('key', row._id)
  data.append('text', row.draft)
  if (row.file) data.append('file', row.file)
  return load(false, data)
}
function remove (row) {
  if (window.confirm(tr('Supprimer définitivement ce message ?', 'Permanently delete this message?'))) load(false, { remove: row._id })
}
watch(tab, () => {
  request++
  selected.value = null
  rows.value = []
  more.value = false
  search.value = ''
  if (tab.value !== 'messages') load()
}, { immediate: true })
</script>

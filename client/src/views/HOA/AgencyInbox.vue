<template>
  <v-tabs v-model="tab" class="mb-3">
    <v-tab v-if="office.owner" value="site/messages">{{ tr('Vitrine', 'Website') }}</v-tab>
    <v-tab value="messages">{{ tr('Tous les biens', 'All properties') }}</v-tab>
  </v-tabs>
  <p class="mb-4">{{ website
    ? tr('Coordonnées déclarées par les visiteurs, à vérifier avant de répondre.', 'Check visitor contact details before replying.')
    : tr('Messages collectifs et échanges privés auxquels vous participez.', 'Group messages and private conversations you participate in.') }}</p>
  <Message v-if="!website && selected" :condo="selected.condo" :thread="selected.thread" :property="selected.property" @back="selected = null" />
  <Messages v-else-if="!website" :fetch-page="conversations" @select="selected = $event" />
  <template v-else>
    <v-alert v-if="error" type="error">{{ label('error') }}</v-alert>
    <p v-else-if="!busy && !rows.length">{{ tr('Aucun message', 'No messages') }}</p>
    <v-card v-for="row in rows" :key="row._id" class="pa-4 mb-3 text-break" variant="outlined">
      <small>{{ new Date(row.created).toLocaleString() }} · {{ row.name }}</small>
      <h3>{{ row.subject }}</h3>
      <p class="my-3" style="white-space: pre-wrap">{{ row.text }}</p>
      <div class="d-flex flex-wrap align-center ga-2">
        <a :href="'mailto:' + encodeURIComponent(row.email).replace('%40', '@')">{{ row.email }}</a> {{ row.phone }}
        <v-btn v-if="office.write" variant="text" color="error" :disabled="busy" @click="remove(row)">{{ tr('Supprimer', 'Delete') }}</v-btn>
        <v-btn prepend-icon="mdi-email-outline" variant="tonal" :href="'mailto:' + encodeURIComponent(row.email).replace('%40', '@') + '?subject=' + encodeURIComponent('Re: ' + row.subject)">{{ tr('Répondre par e-mail', 'Reply by email') }}</v-btn>
      </div>
    </v-card>
    <v-progress-linear v-if="busy" indeterminate />
    <v-btn v-else-if="more" @click="load(true)">{{ tr('Messages précédents', 'Older messages') }}</v-btn>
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
const tab = ref(props.office.owner ? 'site/messages' : 'messages')
const website = computed(() => tab.value === 'site/messages')
const selected = ref()
function conversations (before) {
  return api.office(props.hoa, '/messages?threads=true' + (before ? '&before=' + before : ''))
}
const rows = ref([])
const more = ref(false)
const busy = ref(false)
const error = ref(false)
let request = 0

async function load (append = false, change) {
  const attempt = ++request
  const query = append ? '?before=' + rows.value.at(-1)._id : ''
  if (!append) rows.value = []
  busy.value = true
  error.value = more.value = false
  try {
    const page = await api.office(props.hoa, '/' + tab.value + query, change)
    if (attempt !== request) return
    rows.value.push(...page)
    more.value = page.length === 30
  } catch {
    if (attempt === request) error.value = true
  } finally {
    if (attempt === request) busy.value = false
  }
}
function remove (row) {
  if (window.confirm(tr('Supprimer définitivement ce message ?', 'Permanently delete this message?'))) load(false, { remove: row._id })
}
watch(tab, () => {
  selected.value = null
  if (website.value) load()
}, { immediate: true })
</script>

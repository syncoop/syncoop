<template>
  <v-dialog v-if="data.enabled || data.accounts?.length" v-model="open" max-width="720" @after-leave="clear">
    <template #activator="{ props: button }">
      <v-btn v-bind="button" variant="text" prepend-icon="mdi-api">API v1</v-btn>
    </template>
    <v-card title="REST API v1">
      <v-card-text>
        <a v-if="data.enabled" :href="data.root + '/openapi.json'" target="_blank" rel="noopener">OpenAPI 3.1</a>
        <a v-if="data.swagger" class="ml-4" :href="data.root + '/docs/'" target="_blank" rel="noopener">Swagger UI</a>
        <p class="my-2">{{ data.root }}/oauth/token</p>
        <v-alert v-if="error" type="error">{{ error }}</v-alert>
        <v-alert v-if="credentials" type="info" class="my-4">
          {{ tr('Copiez le secret maintenant. Il ne sera plus affiché.', 'Copy the secret now. It will only be shown once.') }}
          <p>client_id <code>{{ credentials.client_id }}</code></p>
          <p>client_secret <code>{{ credentials.client_secret }}</code></p>
        </v-alert>
        <template v-else-if="data.enabled && write">
          <p class="my-3">{{ tr('Lecture seule sur toute l’agence, y compris les futurs dossiers.', 'Read access covers the whole agency, including future records.') }}</p>
          <v-text-field v-model.trim="name" maxlength="100" :label="tr('Application partenaire', 'Partner application')" />
          <v-select v-model="scopes" :items="data.scopes" multiple chips :label="tr('Autorisations', 'Scopes')" />
          <v-btn :disabled="busy || !name || !scopes.length" color="primary" @click="change({ action: 'create', name, scopes })">{{ tr('Créer un accès', 'Create access') }}</v-btn>
        </template>
        <v-alert v-else-if="!data.enabled" type="warning">{{ tr('Module désactivé', 'Module disabled') }}</v-alert>
        <v-list>
          <v-list-item v-for="client in data.accounts" :key="client._id" :title="client.name">
            <p>{{ client._id }}</p>
            <small>{{ client.scopes.join(' · ') }}</small>
            <template v-if="write" #append>
              <v-btn v-if="confirm !== client._id" variant="text" @click="confirm = client._id">{{ tr('Révoquer', 'Revoke') }}</v-btn>
              <v-btn v-else color="error" :disabled="busy" @click="change({ action: 'revoke', client: client._id })">{{ tr('Confirmer', 'Confirm') }}</v-btn>
            </template>
          </v-list-item>
        </v-list>
        <details v-if="data.history?.length">
          <summary>{{ tr('Activité récente', 'Recent activity') }}</summary>
          <p v-for="row in data.history" :key="row._id">{{ $datetime(row.at) }} · {{ row.name }} · {{ row.resource }} · {{ row.status }}</p>
        </details>
      </v-card-text>
      <v-card-actions><v-btn @click="open = false">{{ tr('Fermer', 'Close') }}</v-btn></v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import api from '@/services/HOAService'
import UIService from '@/services/UIService'
import { useAgency } from './agency'

const props = defineProps({ hoa: String, write: Boolean })
const { tr } = useAgency()
const open = ref(false)
const data = ref({})
const name = ref('')
const scopes = ref([])
const credentials = ref()
const confirm = ref()
const busy = ref(false)
const error = ref('')

function clear () {
  credentials.value = confirm.value = undefined
  error.value = name.value = ''
  scopes.value = []
}
async function load () {
  data.value = await api.externalApi(props.hoa)
}
async function change (command) {
  busy.value = true
  error.value = ''
  try {
    const result = await api.externalApi(props.hoa, command)
    confirm.value = undefined
    if (result.client_secret && open.value) credentials.value = result
    await load()
  } catch (e) {
    error.value = e.response?.data?.message || tr('Opération impossible', 'Operation failed')
  } finally { busy.value = false }
}
onMounted(() => load().catch(e => UIService.showRestError(e)))
</script>

<style scoped>
code { overflow-wrap: anywhere; user-select: all; }
</style>

<template>
  <details class="mb-5" @toggle="toggle">
    <summary class="text-primary">{{ tr('API RESO · Partenaires et visites libres', 'RESO API · Partners and open houses') }}</summary>
    <v-progress-linear v-if="busy" indeterminate />
    <div v-if="data" class="mt-3">
      <v-alert type="info" variant="tonal" density="compact">
        {{ transaction === 'rent' ? tr('Locations publiées', 'Published rentals') : tr('Ventes publiées', 'Published sales') }} ·
        {{ tr('Un accès par partenaire, en lecture seule, pour toutes les annonces actuelles et futures de ce flux.', 'One read-only account per partner for all current and future listings in this feed.') }}
      </v-alert>
      <v-text-field readonly class="mt-3" density="compact" label="RESO Web API" :model-value="data.root" />
      <v-text-field readonly density="compact" label="OAuth2 · client_credentials" :model-value="data.tokenEndpoint" />
      <v-btn :disabled="busy || !data.enabled" variant="tonal" @click="create">{{ tr('Ajouter un partenaire', 'Add a partner') }}</v-btn>
      <v-btn variant="text" :disabled="busy" @click="refresh">{{ tr('Actualiser', 'Refresh') }}</v-btn>
      <v-alert v-if="credentials" type="warning" variant="tonal" class="my-3" closable @click:close="credentials = null">
        {{ tr('Copiez le secret maintenant. Il ne sera plus affiché.', 'Copy the secret now. It cannot be shown again.') }}
        <v-text-field readonly label="client_id" :model-value="credentials.client_id" @focus="$event.target.select()" />
        <v-text-field readonly label="client_secret" :model-value="credentials.client_secret" @focus="$event.target.select()" />
      </v-alert>
      <v-list>
        <v-list-item v-for="account in data.accounts" :key="account._id" :title="account.name" :subtitle="account._id + ' · EntityEvent #' + account.sequence">
          <template #append>
            <v-btn variant="text" color="error" :disabled="busy" @click="revoke(account)">{{ tr('Révoquer', 'Revoke') }}</v-btn>
          </template>
        </v-list-item>
      </v-list>
      <details v-if="data.listings.length">
        <summary>{{ tr('Informations publiques des annonces', 'Public listing details') }}</summary>
        <v-list-item v-for="row in data.listings" :key="row.listing" :title="row.title"
          :subtitle="[row.member, row.start && local(row.start)].filter(Boolean).join(' · ')">
          <template #append><v-btn variant="text" @click="edit(row)">{{ tr('Modifier', 'Edit') }}</v-btn></template>
        </v-list-item>
      </details>
      <details v-if="data.access.length">
        <summary>{{ tr('Derniers accès', 'Recent access') }}</summary>
        <p v-for="item in data.access" :key="item._id">{{ local(item.at) }} · {{ item.name }} · {{ item.resource }} · {{ item.status }}</p>
      </details>
    </div>
    <FormDialog ref="dialog" />
  </details>
</template>

<script setup>
import { ref } from 'vue'
import api from '@/services/HOAService'
import UIService from '@/services/UIService'
import FormDialog from '@/components/FormDialog.vue'
import { useAgency } from './agency'

const props = defineProps({ hoa: String, transaction: String })
const emit = defineEmits(['refresh'])
const { tr } = useAgency()
const dialog = ref()
const busy = ref(false)
const data = ref()
const credentials = ref()
const local = value => new Date(value).toLocaleString()

async function refresh () {
  busy.value = true
  try {
    data.value = await api.resoPartners(props.hoa, props.transaction)
  } catch (error) {
    UIService.showRestError(error)
  } finally { busy.value = false }
}
function toggle (event) {
  if (event.target.open) refresh()
  else credentials.value = null
}
function create () {
  dialog.value.open({
    title: tr('Nouvel accès RESO', 'New RESO access'),
    text: tr('Autoriser la consultation de tout ce flux ?', 'Allow access to this entire feed?'),
    fields: [{ key: 'name', label: tr('Partenaire', 'Partner'), required: true }],
    save: ({ name }) => api.resoAction(props.hoa, { action: 'create', transaction: props.transaction, name }),
    saved: result => { credentials.value = result; return refresh() }
  })
}
function revoke (account) {
  dialog.value.open({
    title: tr('Révoquer immédiatement cet accès ?', 'Revoke this access now?'), text: account.name, confirm: true,
    save: () => api.resoAction(props.hoa, { action: 'revoke', client: account._id }),
    saved: () => { credentials.value = null; return refresh() }
  })
}
function localInput (value) {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
function withOffset (value) {
  if (!value) return undefined
  const offset = -new Date(value).getTimezoneOffset()
  const pad = n => String(Math.abs(n)).padStart(2, '0')
  return value + (value.length === 16 ? ':00' : '') + (offset < 0 ? '-' : '+') + pad(Math.trunc(offset / 60)) + ':' + pad(offset % 60)
}
function edit (row) {
  dialog.value.open({
    title: tr('Données publiques RESO', 'Public RESO information'),
    text: tr('Ces données seront visibles dans le flux et par tous ses partenaires. Videz les deux dates pour retirer la visite.',
      'This information is shared in the feed with all its partners. Clear both dates to remove the open house.') + ' · ' + Intl.DateTimeFormat().resolvedOptions().timeZone,
    values: { member: row.member, start: localInput(row.start), end: localInput(row.end) },
    fields: [
      { key: 'member', label: tr('Nom public du mandataire', 'Public agent name') },
      { key: 'start', type: 'datetime-local', step: 60, label: tr('Début', 'Start') },
      { key: 'end', type: 'datetime-local', step: 60, label: tr('Fin', 'End') }
    ],
    save: ({ member, start, end }) => api.resoAction(props.hoa, {
      action: 'public', transaction: props.transaction, listing: row.listing,
      member: member || undefined, start: withOffset(start), end: withOffset(end)
    }),
    saved: () => { emit('refresh'); return refresh() }
  })
}
</script>

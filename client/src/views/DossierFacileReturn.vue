<template>
  <v-card class="mx-auto my-6 pa-6" max-width="640" title="DossierFacile Connect">
    <template v-if="failed">
      <v-alert type="warning">{{ tr('Partage annulé ou expiré. Vous pouvez reprendre la candidature.', 'Sharing cancelled or expired. You can resume your application.') }}</v-alert>
      <v-btn v-if="back" :href="back">{{ tr('Reprendre', 'Resume') }}</v-btn>
    </template>
    <v-progress-linear v-else indeterminate />
  </v-card>
</template>
<script setup>
import { ref, onMounted } from 'vue'
import api from '@/services/HOAService'
import { useOfficeText } from './HOA/officeText'
const { tr } = useOfficeText()
const failed = ref(false)
const back = ref('')
onMounted(async () => {
  const params = new URLSearchParams(location.search)
  history.replaceState(history.state, '', location.pathname)
  const state = params.get('state')
  const code = params.get('code')
  try {
    const key = 'dfc-' + state
    const token = sessionStorage.getItem(key)
    sessionStorage.removeItem(key)
    if (!/^[a-f0-9]{48}$/.test(token)) throw new Error()
    back.value = '/apply/' + token
    if (!code) throw new Error()
    await api.dossierFacile(token, { state, code })
    location.replace(back.value)
  } catch { failed.value = true }
})
</script>

<template>
  <v-alert v-if="failed" type="warning">{{ tr('Connexion refusée ou expirée.', 'Connection refused or expired.') }}</v-alert>
  <v-progress-linear v-else indeterminate />
</template>
<script setup>
import { ref, onMounted } from 'vue'
import api from '@/services/HOAService'
import { useOfficeText } from './HOA/officeText'
const { tr } = useOfficeText()
const failed = ref(false)
onMounted(async () => {
  const params = new URLSearchParams(location.search)
  history.replaceState(history.state, '', location.pathname)
  const state = params.get('state')
  const code = params.get('code')
  try {
    const { hoa, provider, back } = JSON.parse(sessionStorage.getItem('social-' + state))
    sessionStorage.removeItem('social-' + state)
    if (!code || !state || new URL(back).origin !== location.origin) throw new Error()
    await api.socialLogin(hoa, provider, { state, code })
    location.replace(back)
  } catch { failed.value = true }
})
</script>

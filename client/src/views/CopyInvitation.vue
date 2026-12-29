<template>
  <v-card class="mx-auto my-6 pa-6" max-width="540">
    <h1 class="text-headline-small mb-4">{{ $t('copies.title') }}</h1>
    <v-alert v-if="result" :type="result === 'invalid' ? 'warning' : 'success'">{{ $t('copies.' + result) }}</v-alert>
    <template v-else>
      <p v-if="action === 'accept'" class="mb-4">{{ $t('copies.info') }}</p>
      <v-btn color="primary" :loading="busy" @click="answer">{{ $t('copies.' + action) }}</v-btn>
    </template>
  </v-card>
</template>
<script setup>
import { ref } from 'vue'
import axios from 'axios'
import config from '@/config'

const [action, key] = window.location.hash.slice(1).split('/')
const result = ref(['accept', 'stop'].includes(action) && /^[a-f0-9]{64}$/.test(key) ? '' : 'invalid')
const busy = ref(false)
async function answer () {
  busy.value = true
  try {
    const { data } = await axios.post(config.VITE_API_BASE + '/copies', { action, key })
    result.value = data.ok ? (action === 'accept' ? 'done' : 'stopped') : 'invalid'
    window.history.replaceState(window.history.state, '', window.location.pathname)
  } catch { result.value = 'invalid' } finally { busy.value = false }
}
</script>

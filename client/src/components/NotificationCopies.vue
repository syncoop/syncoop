<template>
  <div class="mt-4">
    <v-btn prepend-icon="mdi-email-multiple-outline" variant="tonal" :aria-expanded="open" @click="toggle">{{ $t('copies.title') }}</v-btn>
    <v-card v-if="open" class="mt-2 pa-4" variant="outlined" :loading="busy">
      <p>{{ $t('copies.help') }}</p>
      <v-list>
        <v-list-item v-for="row in rows" :key="row._id" :title="row.email" :subtitle="$t(row.confirmed ? 'copies.active' : 'copies.pending')">
          <template #append><v-btn icon="mdi-delete-outline" :disabled="busy" variant="text" :aria-label="$t('form.remove')" @click="change(null, row._id)" /></template>
        </v-list-item>
      </v-list>
      <form v-if="rows.length < 5" class="d-flex flex-wrap ga-3 align-center" @submit.prevent="change(email)">
        <v-text-field v-model.trim="email" type="email" required :label="$t('user.email')" hide-details />
        <v-btn type="submit" color="primary" :disabled="busy || !email">{{ $t('copies.invite') }}</v-btn>
      </form>
      <v-alert v-if="error" class="mt-3" type="warning">{{ $t('copies.error') }}</v-alert>
    </v-card>
  </div>
</template>
<script setup>
import { ref } from 'vue'
import api from '@/services/CondominiumService'
const props = defineProps({ condo: String })
const rows = ref([])
const email = ref('')
const error = ref(false)
const busy = ref(false)
const open = ref(false)
function toggle () {
  open.value = !open.value
  if (open.value) change()
}
async function change (address, remove) {
  if (busy.value) return
  busy.value = true
  error.value = false
  try {
    rows.value = await api.notificationCopies(props.condo, address, remove)
    if (address) email.value = ''
  } catch { error.value = true } finally { busy.value = false }
}
</script>

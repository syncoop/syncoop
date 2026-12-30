<template>
  <div v-if="missingAddress || empty || missingSecurity" class="mb-5">
    <v-btn v-if="hidden" variant="text" size="small" prepend-icon="mdi-school-outline" @click="toggle">
      {{ $t('guide.title') }}
    </v-btn>
    <v-card v-else>
      <v-card-title class="d-flex align-center justify-space-between">
        {{ $t('guide.title') }}
        <v-btn variant="text" size="small" @click="toggle">{{ $t('guide.hide') }}</v-btn>
      </v-card-title>
      <v-card-text v-if="done !== null" class="pb-0">
        <v-progress-linear :model-value="done / total * 100" color="primary" height="8" rounded class="mb-2"
          :aria-label="$t('guide.title')" />
        {{ $t('guide.progress', { done, total }) }}
      </v-card-text>
      <v-list density="compact">
        <v-list-item v-if="missingAddress" to="/user/profile" prepend-icon="mdi-map-marker-outline" append-icon="mdi-chevron-right">
          {{ $t('guide.address') }}
        </v-list-item>
        <v-list-item v-if="missingSecurity" to="/user/security" prepend-icon="mdi-shield-key-outline" append-icon="mdi-chevron-right">
          {{ $t('guide.protect') }}
        </v-list-item>
        <v-list-item v-if="empty" prepend-icon="mdi-arrow-down">
          {{ $t(personalEnabled ? 'guide.firstSpace' : 'guide.firstProperty') }}
        </v-list-item>
      </v-list>
    </v-card>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useAuthStore } from '@/store/auth'
import UserService from '@/services/UserService'

const props = defineProps({ portfolioSize: Number, personalEnabled: Boolean })
const storage = 'user-first-steps-' + useAuthStore().user._id
const hidden = ref(localStorage.getItem(storage) === 'hidden')
const missingAddress = ref(null)
const missingSecurity = ref(null)
const total = 3
const empty = computed(() => props.portfolioSize === 0)
const done = computed(() => {
  if (props.portfolioSize == null || missingAddress.value === null || missingSecurity.value === null) return null
  return total - [missingAddress.value, empty.value, missingSecurity.value].filter(Boolean).length
})

function toggle () {
  hidden.value = !hidden.value
  if (hidden.value) localStorage.setItem(storage, 'hidden')
  else localStorage.removeItem(storage)
}

// Only suggest actions confirmed by the corresponding request.
UserService.getProfile().then(({ contact }) => {
  missingAddress.value = ['street', 'postalcode', 'city', 'country'].some(key => !contact.address?.[key]?.trim())
}).catch(() => {})
UserService.call('get', 'security').then(({ twofactor, passkeys }) => {
  missingSecurity.value = !twofactor.enabled && passkeys.length === 0
}).catch(() => {})
</script>

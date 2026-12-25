<template>
  <v-card class="mx-auto" max-width="640">
    <v-card-title class="text-wrap">{{ $t('assistant.authorize') }}</v-card-title>
    <v-progress-linear v-if="sending" indeterminate color="primary"></v-progress-linear>
    <v-card-text v-if="error">
      <v-alert type="error" variant="tonal">{{ error }}</v-alert>
    </v-card-text>
    <template v-else-if="application">
      <v-card-text>
        <p class="text-body-1 mb-4">{{ $t('assistant.ask', { name: application.name }) }}</p>
        <p>{{ $t('assistant.destination') }} <strong>{{ application.redirect }}</strong></p>
        <p v-if="application.host">{{ $t('assistant.publisher') }} <strong>{{ application.host }}</strong></p>
        <v-alert type="warning" color="orange-darken-4" variant="tonal" class="my-4">{{ $t(application.local ? 'assistant.local' : 'assistant.warning') }}</v-alert>
        <v-checkbox :model-value="true" disabled hide-details :label="$t('assistant.scopes.read')"></v-checkbox>
        <v-checkbox v-model="write" hide-details :disabled="sending" :label="$t('assistant.scopes.write')"></v-checkbox>
        <p class="mt-4">{{ $t('assistant.privacy') }}</p>
        <p>{{ $t('assistant.never') }}</p>
      </v-card-text>
      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn variant="text" :disabled="sending" @click="answer(false)">{{ $t('assistant.refuse') }}</v-btn>
        <v-btn color="primary" variant="flat" :disabled="sending" @click="answer(true)">{{ $t('assistant.accept') }}</v-btn>
      </v-card-actions>
    </template>
  </v-card>
</template>

<script>
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import UserService from '@/services/UserService'

/** Page of OAuth: an application asks to act for the user, who comes back to it with the answer. */
export default {
  name: 'Authorize',
  data: () => ({
    application: undefined,
    write: false,
    error: undefined,
    sending: false
  }),
  computed: {
    ...mapStores(useAuthStore)
  },
  created () {
    this.run(async () => {
      const application = await UserService.describeApplication(this.$route.query)
      if (!this.leave(application)) {
        this.write = application.scopes.includes('write')
        this.application = application
      }
    })
  },
  methods: {
    leave ({ location }) {
      if (location) {
        window.location.assign(location)
      }
      return !!location
    },
    async run (action) {
      this.sending = true
      try {
        await action()
      } catch (error) {
        // The session was too old: this page comes back after the sign-in
        if (!this.authStore.status.loggedIn) {
          this.$router.replace({ path: '/login', query: { redirect: this.$route.fullPath } })
          return
        }
        const key = 'error.codes.' + error?.data?.code
        this.error = this.$t(this.$te(key) ? key : 'assistant.unavailable')
      }
      this.sending = false
    },
    answer (accepted) {
      return this.run(async () => this.leave(await UserService.answerApplication(this.$route.query, accepted, this.write ? ['write'] : [])))
    }
  }
}
</script>

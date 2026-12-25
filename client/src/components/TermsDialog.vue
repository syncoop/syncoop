<template>
  <v-dialog v-model="shown" max-width="600" persistent>
    <v-card>
      <v-card-title>{{ $t('legal.changed_title') }}</v-card-title>
      <v-card-text>
        <p>{{ $t('legal.changed_text') }}</p>
        <LegalAcceptance v-model="version" name="terms" :links="['terms', 'privacy']" :disabled="sending" optional />
      </v-card-text>
      <v-card-actions class="flex-wrap">
        <v-btn variant="text" @click="logout">{{ $t('legal.leave') }}</v-btn>
        <v-btn variant="text" @click="$router.push('/user/data')">{{ $t('privacy.title') }}</v-btn>
        <v-spacer></v-spacer>
        <v-btn color="primary" variant="text" :disabled="!version || sending" @click="accept">{{ $t('legal.accept') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script>
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import { versions } from '@/plugins/legal'
import LegalAcceptance from '@/components/LegalAcceptance.vue'
import UserService from '@/services/UserService'
import UIService from '@/services/UIService'

// Pages which stay available without accepting: the texts, the documents, and what allows to leave
const FREE = /^\/(terms|privacy|processing|legal|license|trademark|about|pdf\/.*|vote\/.*|user\/data)$/

/** Asks the users who did not accept the current terms of use. */
export default {
  name: 'TermsDialog',
  components: {
    LegalAcceptance
  },
  data: () => ({
    missing: false,
    version: undefined,
    sending: false
  }),
  computed: {
    ...mapStores(useAuthStore),
    shown () {
      return this.missing && this.authStore.status.loggedIn && !FREE.test(this.$route.path)
    }
  },
  watch: {
    'authStore.user._id': {
      immediate: true,
      async handler (userid) {
        this.missing = false
        if (userid) {
          try {
            const { terms } = await UserService.getProfile()
            this.missing = terms?.version !== versions.terms
          } catch {
            // The page shows its own errors
          }
        }
      }
    }
  },
  methods: {
    async accept () {
      this.sending = true
      try {
        await UserService.acceptTerms(this.version)
        this.missing = false
      } catch (error) {
        UIService.showRestError(error)
      }
      this.sending = false
    },
    logout () {
      this.authStore.logout()
      this.$router.push('/')
    }
  }
}
</script>

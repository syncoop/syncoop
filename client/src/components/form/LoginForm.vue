<template>
    <v-form @submit.prevent="$validated($event, onSubmit)">
      <v-card class="d-flex flex-column">
        <v-card-title>{{ $t('user.login') }}</v-card-title>

        <v-card-text v-if="challenge" class="d-flex flex-column">
          <p class="mb-4">{{ $t(method === 'email' ? 'twofactor.login_email' : 'twofactor.login') }}</p>
          <v-text-field v-model="code" autofocus autocomplete="one-time-code" :disabled="sending" :label="$t('twofactor.code')" :rules="$rules('required', $t('twofactor.code'))" required></v-text-field>
          <v-btn v-if="method === 'email'" class="align-self-start" variant="text" size="small" :disabled="sending" @click="resend">{{ $t('twofactor.resend') }}</v-btn>
        </v-card-text>
        <v-card-text v-else class="d-flex flex-column">
          <v-alert v-if="authStore.expired" type="info" variant="tonal" class="mb-4">{{ $t('passkey.expired') }}</v-alert>
          <v-text-field v-model="form.username" autocomplete="username" :disabled="sending" :label="$t('user.username')"
          :rules="$rules('required', $t('user.username'))" required></v-text-field>
          <v-text-field v-model="form.password" autocomplete="current-password" :disabled="sending" :label="$t('user.password')"
          :append-inner-icon="showPassword ? 'mdi-eye' : 'mdi-eye-off'" @click:append-inner="showPassword = !showPassword"
          :type="showPassword ? 'text' : 'password'" :rules="$rules('required', $t('user.password'))" required></v-text-field>
        </v-card-text>

        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

        <v-card-actions>
          <v-btn type="submit" :disabled="sending" color="primary" variant="text">{{ $t('user.login') }}</v-btn>
          <v-spacer></v-spacer>
          <v-btn @click="$router.push('/lostpassword')" variant="text">{{ $t('user.security.lostpassword') }}</v-btn>
        </v-card-actions>

        <v-card-text v-if="hasPasskeys && !challenge" class="d-flex flex-column pt-0">
          <div class="d-flex align-center ga-4 mb-4"><v-divider></v-divider>{{ $t('passkey.or') }}<v-divider></v-divider></div>
          <v-btn color="primary" variant="outlined" prepend-icon="mdi-fingerprint" :disabled="sending" @click="usePasskey">{{ $t('passkey.login') }}</v-btn>
        </v-card-text>
      </v-card>
      <v-snackbar v-model="showSent">{{ $t(sent ? 'twofactor.sent' : 'twofactor.wait') }}</v-snackbar>
    </v-form>
</template>

<script>
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import AuthService from '@/services/AuthService'
import UIService from '@/services/UIService'
import { isCanceled, isSupported } from '@/utils/passkey'

export default {
  props: {
    initialChallenge: Object
  },
  data: () => ({
    form: {
      username: null,
      password: null
    },
    challenge: undefined,
    method: undefined,
    hasPasskeys: isSupported(),
    showSent: false,
    sent: false,
    code: null,
    showPassword: false,
    sending: false
  }),
  computed: {
    ...mapStores(useAuthStore),
    loggedIn () {
      return this.authStore.status.loggedIn
    },
    /** Only a page of this website. */
    destination () {
      const { redirect } = this.$route.query
      return typeof redirect === 'string' && /^\/(?![/\\])/.test(redirect) && !redirect.startsWith('/login') ? redirect : '/user/dashboard'
    }
  },
  created () {
    if (this.initialChallenge) {
      this.challenge = this.initialChallenge.challenge
      this.method = this.initialChallenge.method
    } else if (this.loggedIn) {
      this.$router.push(this.destination)
    }
  },
  methods: {
    async usePasskey () {
      this.sending = true
      try {
        await this.authStore.loginPasskey()
        this.$router.push(this.destination)
      } catch (error) {
        if (!isCanceled(error)) {
          UIService.showRestError(error.response || error, this.$t('error.user.authentication'))
        }
        this.sending = false
      }
    },
    async resend () {
      try {
        this.sent = (await AuthService.resendCode(this.challenge)).sent
        this.showSent = true
      } catch (error) {
        UIService.showRestError(error.response || error)
      }
    },
    onSubmit () {
      this.sending = true

      this.authStore.login(this.challenge ? { challenge: this.challenge, code: this.code } : this.form).then(
        (result) => {
          if (result?.challenge) {
            this.challenge = result.challenge
            this.method = result.method
            this.sending = false
            return
          }
          this.$router.push(this.destination)
        },
        error => {
          UIService.showRestError(error.response?.data?.code ? error.response : error, this.$t('error.user.authentication'))
          this.sending = false
        }
      )
    }
  }
}
</script>

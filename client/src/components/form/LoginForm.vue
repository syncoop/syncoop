<template>
    <v-form @submit.prevent="$validated($event, onSubmit)">
      <v-card class="d-flex flex-column">
        <v-card-title>{{ $t('user.login') }}</v-card-title>

        <v-card-text v-if="challenge" class="d-flex flex-column">
          <p class="mb-4">{{ $t('twofactor.login') }}</p>
          <v-text-field v-model="code" autofocus autocomplete="one-time-code" :disabled="sending" :label="$t('twofactor.code')" :rules="$rules('required', $t('twofactor.code'))" required></v-text-field>
        </v-card-text>
        <v-card-text v-else class="d-flex flex-column">
          <v-text-field v-model="form.username" :disabled="sending" :label="$t('user.username')"
          :rules="$rules('required', $t('user.username'))" required></v-text-field>
          <v-text-field v-model="form.password" :disabled="sending" :label="$t('user.password')"
          :append-inner-icon="showPassword ? 'mdi-eye' : 'mdi-eye-off'" @click:append-inner="showPassword = !showPassword"
          :type="showPassword ? 'text' : 'password'" :rules="$rules('required', $t('user.password'))" required></v-text-field>
        </v-card-text>

        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

        <v-card-actions>
          <v-btn type="submit" :disabled="sending" color="primary" variant="text">{{ $t('user.login') }}</v-btn>
          <v-spacer></v-spacer>
          <v-btn @click="$router.push('/lostpassword')" variant="text">{{ $t('user.security.lostpassword') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-form>
</template>

<script>
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import UIService from '@/services/UIService'

export default {
  data: () => ({
    form: {
      username: null,
      password: null
    },
    challenge: undefined,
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
      return typeof redirect === 'string' && redirect.startsWith('/authorize?') ? redirect : '/user/dashboard'
    }
  },
  created () {
    if (this.loggedIn) {
      this.$router.push(this.destination)
    }
  },
  methods: {
    onSubmit () {
      this.sending = true

      this.authStore.login(this.challenge ? { challenge: this.challenge, code: this.code } : this.form).then(
        (result) => {
          if (result?.challenge) {
            this.challenge = result.challenge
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

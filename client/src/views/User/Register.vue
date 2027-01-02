<template>
  <div class="small-page">
    <v-form @submit.prevent="$validated($event, onSubmit)">
      <v-card>
        <v-card-title>{{ $t('user.register') }}</v-card-title>

        <v-card-text>
          <div class="field-grid">
            <div class="w-100">
              <v-text-field autocomplete="username" v-model.trim="form.username" :disabled="sending" :label="$t('user.username')"
              :rules="$rules('required|username', $t('user.username'))" required></v-text-field>
            </div>
            <div class="w-100">
              <v-text-field v-model="form.password" autocomplete="password" :disabled="sending" :label="$t('user.password')"
              :append-inner-icon="showPassword ? 'mdi-eye' : 'mdi-eye-off'" @click:append-inner="showPassword = !showPassword"
              :type="showPassword ? 'text' : 'password'" :rules="$rules('required|min:12', $t('user.password'))" required></v-text-field>
            </div>
            <div class="w-50">
              <v-text-field v-model.trim="form.contact.firstname" autocomplete="given-name" :disabled="sending" :label="$t('user.firstname')"
              :rules="$rules('required|alpha|min:2', $t('user.firstname'))" required></v-text-field>
            </div>
            <div class="w-50">
              <v-text-field v-model.trim="form.contact.lastname" autocomplete="family-name" :disabled="sending" :label="$t('user.lastname')"
              :rules="$rules('required|alpha|min:2', $t('user.lastname'))" required></v-text-field>
            </div>
            <div class="w-100">
              <v-text-field autocomplete="email" v-model.trim="form.contact.email" :disabled="sending" :label="$t('user.email')"
              :rules="$rules('required|email', $t('user.email'))" required></v-text-field>
            </div>
          </div>
          <CaptchaField ref="captcha" purpose="register" />
          <LegalAcceptance v-model="form.terms" name="terms" :links="['terms', 'privacy']" :disabled="sending" />
        </v-card-text>

        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

        <v-card-actions>
          <v-btn type="submit" :disabled="sending" color="primary" variant="text">{{ $t('user.create') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-form>
  </div>
</template>

<script>
import CaptchaField from '@/components/CaptchaField.vue'
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import LegalAcceptance from '@/components/LegalAcceptance.vue'
import UIService from '@/services/UIService'

export default {
  name: 'Register',
  components: {
    CaptchaField, LegalAcceptance
  },
  data: () => ({
    form: {
      username: null,
      password: null,
      contact: {
        firstname: null,
        lastname: null,
        email: null
      },
      terms: undefined
    },
    showPassword: false,
    sending: false
  }),
  computed: {
    ...mapStores(useAuthStore)
  },
  methods: {
    onSubmit () {
      this.showError = false
      this.sending = true

      this.authStore.register({ ...this.form, captcha: this.$refs.captcha.proof }).then(
        () => {
          this.$router.push('/login')
        },
        error => {
          this.$refs.captcha?.reset(error)
          UIService.showRestError(error.response?.data?.code ? error.response : error, this.$t('error.user.registration'))
          this.sending = false
        }
      )
    }
  }
}
</script>

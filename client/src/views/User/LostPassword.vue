<template>
  <div class="w-100">
    <v-form v-if="!showSuccess" @submit.prevent="$validated($event, onSubmit)">
      <v-card>
        <v-card-title>{{ $t('user.security.lostpassword') }}</v-card-title>

        <v-card-text>
          <div class="w-100">
            <v-text-field autocomplete="email" v-model="email" :disabled="sending" :label="$t('user.email')"
            :rules="$rules('required|email', $t('user.email'))" required></v-text-field>
          </div>
          <CaptchaField ref="captcha" purpose="reset" />
        </v-card-text>

        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

        <v-card-actions>
          <v-btn type="submit" :disabled="sending" color="primary" variant="text">{{ $t('form.send') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-form>
    <div v-if="showSuccess">
      {{ $t('user.security.resetsent') }}
    </div>
  </div>
</template>

<script>
import CaptchaField from '@/components/CaptchaField.vue'
import AuthService from '@/services/AuthService'
import UIService from '@/services/UIService'

export default {
  name: 'LostPassword',
  components: { CaptchaField },
  data: () => ({
    email: null,
    showSuccess: false,
    sending: false
  }),
  methods: {
    onSubmit () {
      this.sending = true
      AuthService.lostPassword(this.email, this.$refs.captcha.proof).then(() => {
        this.showSuccess = true
      },
      error => {
        this.$refs.captcha?.reset(error)
        UIService.showRestError(error)
      }).finally(() => { this.sending = false })
    }
  }
}
</script>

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
import AuthService from '@/services/AuthService'
import UIService from '@/services/UIService'

export default {
  name: 'LostPassword',
  data: () => ({
    email: null,
    showSuccess: false,
    sending: false
  }),
  methods: {
    onSubmit () {
      AuthService.lostPassword(this.email).then(() => {
        this.showSuccess = true
      },
      UIService.showRestError)
    }
  }
}
</script>

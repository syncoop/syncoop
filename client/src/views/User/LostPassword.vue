<template>
  <v-flex xs12>
    <validation-observer v-if="!showSuccess" v-slot="{ handleSubmit }">
      <form @submit.prevent="handleSubmit(onSubmit)">
        <v-card>
          <v-card-title>{{ $t('user.security.lostpassword') }}</v-card-title>

          <v-card-text>
            <v-flex xs12>
              <validation-provider :name="$t('user.email')" autocomplete="email" rules="required|email" v-slot="{ errors }">
                <v-text-field v-model="email" :disabled="sending" :label="$t('user.email')"
                :error-messages="errors" required></v-text-field>
              </validation-provider>
            </v-flex>
          </v-card-text>

          <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

          <v-card-actions>
            <v-btn type="submit" :disabled="sending" color="primary" text>{{ $t('form.send') }}</v-btn>
          </v-card-actions>
        </v-card>

        <v-snackbar v-model="showError">{{ latestError }}</v-snackbar>
      </form>
    </validation-observer>
    <div v-if="showSuccess">
      {{ $t('user.security.resetsent') }}
    </div>
  </v-flex>
</template>

<script>
import AuthService from '@/services/AuthService'

export default {
  name: 'LostPassword',
  data: () => ({
    email: null,
    showError: false,
    showSuccess: false,
    latestError: null,
    sending: false
  }),
  methods: {
    onSubmit () {
      AuthService.lostPassword(this.email).then(() => {
        this.showSuccess = true
      },
      error => {
        this.showError = true
        this.latestError = error
      })
    }
  }
}
</script>

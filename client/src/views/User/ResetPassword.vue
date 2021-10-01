<template>
  <v-flex xs12>
    <validation-observer v-if="!showSuccess" v-slot="{ handleSubmit }">
      <form @submit.prevent="handleSubmit(onSubmit)">
        <v-card>
          <v-card-title>{{ $t('user.security.changepassword') }}</v-card-title>

          <v-card-text>
            <v-flex xs12>
              <validation-provider v-slot="{ errors }" :name="$t('user.security.newpassword')" rules="required|min:4">
                <v-text-field v-model="newpassword" autocomplete="password" :disabled="sending" :label="$t('user.security.newpassword')"
                :append-icon="showNewPassword ? 'mdi-eye' : 'mdi-eye-off'" @click:append="showNewPassword = !showNewPassword"
                :type="showNewPassword ? 'text' : 'password'" :error-messages="errors" required></v-text-field>
              </validation-provider>
            </v-flex>
          </v-card-text>

          <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

          <v-card-actions>
            <v-btn type="submit" :disabled="sending" color="primary" text>{{ $t('form.update.button') }}</v-btn>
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
  name: 'ResetPassword',
  data: () => ({
    newpassword: null,
    showError: false,
    showNewPassword: false,
    latestError: null,
    sending: false
  }),
  methods: {
    onSubmit () {
      AuthService.resetPassword(this.$route.params.email, this.$route.params.code, this.newpassword).then(() => {
        this.$router.push('/login')
      },
      error => {
        this.showError = true
        this.latestError = error
      })
    }
  }
}
</script>

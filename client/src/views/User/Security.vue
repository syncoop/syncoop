<template>
  <v-flex xs12>
    <validation-observer v-slot="{ handleSubmit }">
      <form @submit.prevent="handleSubmit(onSubmit)">
        <v-card>
          <v-card-title>{{ $t('user.security.changepassword') }}</v-card-title>

          <v-card-text>
            <validation-provider v-slot="{ errors }" :name="$t('user.security.currentpassword')" rules="required|min:4">
              <v-text-field v-model="form.password" autocomplete="password" :disabled="sending" :label="$t('user.security.currentpassword')"
              :append-icon="showCurrentPassword ? 'mdi-eye' : 'mdi-eye-off'" @click:append="showCurrentPassword = !showCurrentPassword"
              :type="showCurrentPassword ? 'text' : 'password'" :error-messages="errors" required></v-text-field>
            </validation-provider>
            <validation-provider v-slot="{ errors }" :name="$t('user.security.newpassword')" rules="required|min:4">
              <v-text-field v-model="form.newpassword" autocomplete="password" :disabled="sending" :label="$t('user.security.newpassword')"
              :append-icon="showNewPassword ? 'mdi-eye' : 'mdi-eye-off'" @click:append="showNewPassword = !showNewPassword"
              :type="showNewPassword ? 'text' : 'password'" :error-messages="errors" required></v-text-field>
            </validation-provider>
          </v-card-text>

          <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

          <v-card-actions>
            <v-btn type="submit" :disabled="sending" color="primary" text>{{ $t('form.update.button') }}</v-btn>
          </v-card-actions>
        </v-card>

        <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
        <v-snackbar v-model="showError">{{ $t('error.form.update') }}<br />{{ latestError }}</v-snackbar>
      </form>
    </validation-observer>
  </v-flex>
</template>

<script>
import UserService from '../../services/UserService'

export default {
  name: 'Security',
  data: () => ({
    form: {
      password: null,
      newpassword: null
    },
    showCurrentPassword: false,
    showNewPassword: false,
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false
  }),
  methods: {
    resetForm () {
      this.form.password = null
      this.form.newpassword = null
    },
    onSubmit () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      UserService.updatePassword(this.form).then(
        () => {
          this.resetForm()
          this.showSuccess = true
          this.sending = false
        },
        error => {
          this.showError = true
          this.latestError = error
          this.sending = false
        }
      )
    }
  }
}
</script>

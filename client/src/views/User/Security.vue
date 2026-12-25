<template>
  <div class="w-100">
    <v-form @submit.prevent="$validated($event, onSubmit)">
      <v-card>
        <v-card-title>{{ $t('user.security.changepassword') }}</v-card-title>

        <v-card-text>
          <v-text-field v-model="form.password" autocomplete="password" :disabled="sending" :label="$t('user.security.currentpassword')"
          :append-inner-icon="showCurrentPassword ? 'mdi-eye' : 'mdi-eye-off'" @click:append-inner="showCurrentPassword = !showCurrentPassword"
          :type="showCurrentPassword ? 'text' : 'password'" :rules="$rules('required', $t('user.security.currentpassword'))" required></v-text-field>
          <v-text-field v-model="form.newpassword" autocomplete="password" :disabled="sending" :label="$t('user.security.newpassword')"
          :append-inner-icon="showNewPassword ? 'mdi-eye' : 'mdi-eye-off'" @click:append-inner="showNewPassword = !showNewPassword"
          :type="showNewPassword ? 'text' : 'password'" :rules="$rules('required|min:12', $t('user.security.newpassword'))" required></v-text-field>
        </v-card-text>

        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

        <v-card-actions>
          <v-btn type="submit" :disabled="sending" color="primary" variant="text">{{ $t('form.update.button') }}</v-btn>
        </v-card-actions>
      </v-card>

      <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
    </v-form>
    <TwoFactor class="mt-6" />
    <Applications class="mt-6" />
  </div>
</template>

<script>
import Applications from '@/components/Applications.vue'
import TwoFactor from '@/components/TwoFactor.vue'
import UserService from '../../services/UserService'
import UIService from '@/services/UIService'

export default {
  name: 'Security',
  components: {
    Applications,
    TwoFactor
  },
  data: () => ({
    form: {
      password: null,
      newpassword: null
    },
    showCurrentPassword: false,
    showNewPassword: false,
    showSuccess: false,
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
          UIService.showRestError(error, this.$t('error.form.update'))
          this.sending = false
        }
      )
    }
  }
}
</script>

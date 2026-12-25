<template>
  <div class="w-100">
    <v-form v-if="!showSuccess" @submit.prevent="$validated($event, onSubmit)">
      <v-card>
        <v-card-title>{{ $t('user.security.changepassword') }}</v-card-title>

        <v-card-text>
          <div class="w-100">
            <v-text-field v-model="newpassword" autocomplete="password" :disabled="sending" :label="$t('user.security.newpassword')"
            :append-inner-icon="showNewPassword ? 'mdi-eye' : 'mdi-eye-off'" @click:append-inner="showNewPassword = !showNewPassword"
            :type="showNewPassword ? 'text' : 'password'" :rules="$rules('required|min:12', $t('user.security.newpassword'))" required></v-text-field>
          </div>
        </v-card-text>

        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

        <v-card-actions>
          <v-btn type="submit" :disabled="sending" color="primary" variant="text">{{ $t('form.update.button') }}</v-btn>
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
  name: 'ResetPassword',
  data: () => ({
    showSuccess: false,
    newpassword: null,
    showNewPassword: false,
    sending: false
  }),
  methods: {
    onSubmit () {
      AuthService.resetPassword(this.$route.params.email, this.$route.params.code, this.newpassword).then(() => {
        this.$router.push('/login')
      },
      UIService.showRestError)
    }
  }
}
</script>

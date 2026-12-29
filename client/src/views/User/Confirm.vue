<template>
  <div class="w-100">
    <h3 class="text-headline-large mb-5">{{ $t(isAccount ? 'user.confirm.title' : 'user.newemail.title') }}</h3>
    <LoginForm v-if="secondFactor" :initial-challenge="secondFactor" />
    <div v-else-if="confirmed">
      <span>{{ $t('user.newemail.success') }}</span>
      <v-btn color="primary" @click="$router.push('/login')" variant="text">{{ $t('user.login') }}</v-btn>
    </div>
    <template v-else>
      <v-alert v-if="showError" type="error" variant="tonal" class="mb-4">{{ $t(isAccount ? 'user.confirm.error' : 'user.newemail.error') }}</v-alert>
      <v-form v-if="isAccount" @submit.prevent="$validated($event, confirm)">
        <p class="mb-4">{{ $t('user.confirm.password') }}</p>
        <v-text-field v-model="password" type="password" autocomplete="current-password" :disabled="sending" :label="$t('user.password')" :rules="$rules('required', $t('user.password'))"></v-text-field>
        <v-btn type="submit" color="primary" :disabled="sending">{{ $t('user.confirm.button') }}</v-btn>
        <v-btn to="/lostpassword" variant="text" class="ml-2">{{ $t('user.security.lostpassword') }}</v-btn>
      </v-form>
    </template>
  </div>
</template>
<script>
import AuthService from '@/services/AuthService'
import UIService from '@/services/UIService'
import LoginForm from '@/components/form/LoginForm.vue'
import { useAuthStore } from '@/store/auth'

/** Of an account, with its password as somebody else could have registered with this address, or of a new email address. */
export default {
  components: { LoginForm },
  data: () => ({
    secondFactor: null,
    confirmed: false,
    password: null,
    sending: false,
    showError: false
  }),
  computed: {
    isAccount () {
      return !!this.$route.params.username
    }
  },
  mounted: function () {
    if (!this.isAccount) {
      this.confirm()
    }
  },
  methods: {
    async confirm () {
      const { username, code } = this.$route.params
      Object.assign(this, { sending: true, showError: false })
      try {
        if (this.isAccount) {
          const result = await useAuthStore().login({ username, confirmationCode: code, password: this.password })
          this.password = null
          if (result?.challenge) {
            this.secondFactor = result
          } else {
            await this.$router.replace('/user/dashboard')
          }
        } else {
          this.confirmed = !!await AuthService.confirmEmail(code)
          this.showError = !this.confirmed
        }
      } catch (error) {
        if (error.response?.data?.code) {
          UIService.showRestError(error.response)
        } else {
          this.showError = true
        }
      }
      this.sending = false
    }
  }
}
</script>

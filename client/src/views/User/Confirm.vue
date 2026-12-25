<template>
  <div class="w-100">
    <h3 class="text-display-small mt-5 mb-5">{{ $t($route.params.username ? 'user.confirm.title' : 'user.newemail.title') }}</h3>
    <div v-if="showError">{{ $t($route.params.username ? 'user.confirm.error' : 'user.newemail.error') }}</div>
    <div v-if="confirmed">
      <span>{{ $t($route.params.username ? 'user.confirm.success' : 'user.newemail.success') }}</span>
      <v-btn color="primary" @click="$router.push('/login')" variant="text">{{ $t('user.login') }}</v-btn>
    </div>
  </div>
</template>
<script>
import AuthService from '@/services/AuthService'

export default {
  data: () => ({
    confirmed: false,
    showError: false
  }),
  mounted: function () {
    // Of an account, or of a new email address
    const { username, code } = this.$route.params
    const confirming = username ? AuthService.confirm(username, code) : AuthService.confirmEmail(code)
    confirming.then(
      (updated) => {
        if (updated) {
          this.confirmed = true
        } else {
          this.showError = true
        }
      },
      () => {
        this.showError = true
      }
    )
  }
}
</script>

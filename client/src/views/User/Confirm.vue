<template>
  <div class="w-100">
    <h3 class="text-display-small mt-5 mb-5">{{ $t('user.confirm.title') }}</h3>
    <div v-if="showError">{{ $t('user.confirm.error') }}</div>
    <div v-if="confirmed">
      <span>{{ $t('user.confirm.success') }}</span>
      <v-btn color="primary" @click="$router.push('/login')" variant="text">{{ $t('user.login') }}</v-btn>
    </div>
  </div>
</template>
<script>
import AuthService from '@/services/AuthService'
import UIService from '@/services/UIService'

export default {
  data: () => ({
    confirmed: false,
    showError: false
  }),
  mounted: function () {
    AuthService.confirm(this.$route.params.username, this.$route.params.code).then(
      (updated) => {
        if (updated) {
          this.confirmed = true
        } else {
          this.showError = true
        }
      },
      UIService.showRestError
    )
  }
}
</script>

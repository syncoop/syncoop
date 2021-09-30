<template>
  <v-flex xs12>
    <h3 class="v-heading text-h3 mt-5 mb-5">{{ $t('user.confirm.title') }}</h3>
    <div v-if="showError">{{ $t('user.confirm.error') }} {{ latestError }}</div>
    <div v-if="confirmed">
      <span>{{ $t('user.confirm.success') }}</span>
      <v-btn color="primary" @click="$router.push('/login')" text>{{ $t('user.login') }}</v-btn>
    </div>
  </v-flex>
</template>
<script>
import AuthService from '@/services/AuthService'

export default {
  data: () => ({
    showError: false,
    latestError: '',
    confirmed: false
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
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  }
}
</script>

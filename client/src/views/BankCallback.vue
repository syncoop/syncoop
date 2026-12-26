<template>
  <div>
    <h3 class="text-headline-large my-5">{{ $t('bank.connect') }}</h3>
    <v-progress-linear v-if="!failed" indeterminate color="primary"></v-progress-linear>
    <v-alert v-else type="error" variant="tonal">{{ $t('bank.connect_failed') }}</v-alert>
    <v-btn v-if="failed && condoid" class="mt-4" color="primary" @click="$router.push('/condominium/' + condoid + '/bank')">{{ $t('bank.title') }}</v-btn>
  </div>
</template>

<script>
import BankService from '@/services/BankService'
import UIService from '@/services/UIService'

/** Where the bank sends the user back, after their agreement. */
export default {
  name: 'BankCallback',
  data: () => ({
    failed: false,
    condoid: undefined
  }),
  mounted: async function () {
    const { code, state } = this.$route.query
    const condoid = String(state || '').split('.')[0]
    this.condoid = /^[0-9a-f]{24}$/.test(condoid) ? condoid : undefined
    if (!code || !this.condoid) {
      this.failed = true
      return
    }
    try {
      await BankService.call(this.condoid, 'post', '/bank/connection', { state, code })
      this.$router.replace('/condominium/' + this.condoid + '/bank')
    } catch (error) {
      this.failed = true
      UIService.showRestError(error)
    }
  }
}
</script>

<template>
  <ServiceCallback :title="$t('bank.connect')" :error="$t('bank.connect_failed')" :back="condoid && '/condominium/' + condoid + '/bank'" :back-label="$t('bank.title')" :run="$route.query.code ? finish : undefined" />
</template>

<script>
import ServiceCallback from '@/components/ServiceCallback.vue'
import BankService from '@/services/BankService'

/** Where the bank sends the user back, after their agreement. */
export default {
  name: 'BankCallback',
  components: {
    ServiceCallback
  },
  computed: {
    condoid () {
      return /^([0-9a-f]{24})\./.exec(this.$route.query.state)?.[1]
    }
  },
  methods: {
    finish () {
      const { code, state } = this.$route.query
      return BankService.call(this.condoid, 'post', '/bank/connection', { state, code })
    }
  }
}
</script>

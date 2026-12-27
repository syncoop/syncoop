<template>
  <ServiceCallback :title="$t('meter.link')" :error="$t('meter.link_failed')" :back="condoid && '/condominium/' + condoid + '/meters'" :back-label="$t('meter.title')" :run="$route.query.autorisation_id ? finish : undefined" />
</template>

<script>
import ServiceCallback from '@/components/ServiceCallback.vue'
import ConnectorService from '@/services/ConnectorService'

/** Where Enedis sends the user back, once they agreed or refused. */
export default {
  name: 'MeterCallback',
  components: {
    ServiceCallback
  },
  computed: {
    condoid () {
      return /^([0-9a-f]{24})[0-9a-f]+$/.exec(this.$route.query.state)?.[1]
    }
  },
  methods: {
    finish () {
      return ConnectorService.call(this.condoid, 'post', '/meters/links/agreement', this.$route.query)
    }
  }
}
</script>

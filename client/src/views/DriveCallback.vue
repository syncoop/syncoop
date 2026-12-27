<template>
  <ServiceCallback :title="$t('drive.title')" :error="$t('drive.connect_failed')" :back="hoaid ? '/hoa/' + hoaid + '/settings' : '/user/drive'" :back-label="$t('drive.back')" :run="$route.query.code && provider ? finish : undefined" />
</template>

<script>
import ServiceCallback from '@/components/ServiceCallback.vue'
import ConnectorService from '@/services/ConnectorService'
import UserService from '@/services/UserService'

/** Where Google or Microsoft send the user back, once they gave the access to their drive or refused it. */
export default {
  name: 'DriveCallback',
  components: {
    ServiceCallback
  },
  computed: {
    hoaid () {
      return /^([0-9a-f]{24})\./.exec(this.$route.query.state)?.[1]
    },
    provider () {
      return /^[^.]+\.([a-z][a-z0-9]*)\./.exec(this.$route.query.state)?.[1]
    }
  },
  methods: {
    finish () {
      const { code, state } = this.$route.query
      const path = 'drive/' + this.provider + '/connection'
      return this.hoaid ? ConnectorService.callOrganisation(this.hoaid, 'put', '/' + path, { state, code }) : UserService.call('put', path, { state, code })
    }
  }
}
</script>

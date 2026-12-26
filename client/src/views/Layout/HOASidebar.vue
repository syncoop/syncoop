<template>
  <v-navigation-drawer width="280">
    <v-list-item :title="$t('hoa.title')"></v-list-item>

    <v-divider></v-divider>

    <v-list density="compact">
      <v-list-item @click="$router.push(getHOALink('dashboard'))" prepend-icon="mdi-view-dashboard" :title="$t('menu.dashboard')"></v-list-item>
      <v-list-item @click="$router.push(getHOALink('settings'))" prepend-icon="mdi-cog" :title="$t('menu.settings')"></v-list-item>
      <v-list-item v-if="hasPlan" @click="$router.push(getHOALink('plan'))" prepend-icon="mdi-star-circle" :title="$t('plan.title')"></v-list-item>
      <v-list-item @click="$router.push('/help')" prepend-icon="mdi-help-circle" :title="$t('menu.help')"></v-list-item>
    </v-list>
  </v-navigation-drawer>
</template>
<script>
import ConnectorService from '@/services/ConnectorService'

export default {
  data: () => ({
    hasPlan: false
  }),
  watch: {
    /** Only the owner of the organisation can order it, when there is one. */
    '$route.params.hoaid': {
      immediate: true,
      async handler (hoaid) {
        this.hasPlan = !!hoaid && await ConnectorService.callOrganisation(hoaid, 'get', '/plan').then(({ enabled }) => enabled, () => false)
      }
    }
  },
  methods: {
    getHOALink (sublink) {
      return '/hoa/' + this.$route.params.hoaid + '/' + sublink
    }
  }
}
</script>

<template>
  <v-navigation-drawer width="280">
    <SectionHeader />

    <v-divider></v-divider>

    <v-list density="compact" color="primary">
      <v-list-item :to="getHOALink('dashboard')" prepend-icon="mdi-view-dashboard" :title="$t('menu.dashboard')"></v-list-item>
      <v-list-item :to="getHOALink('settings')" prepend-icon="mdi-cog" :title="$t('menu.settings')"></v-list-item>
      <v-list-item v-if="hasPlan" :to="getHOALink('plan')" prepend-icon="mdi-star-circle" :title="$t('plan.title')"></v-list-item>
      <v-list-item :to="'/help'" prepend-icon="mdi-help-circle" :title="$t('menu.help')"></v-list-item>
    </v-list>
  </v-navigation-drawer>
</template>
<script>
import ConnectorService from '@/services/ConnectorService'
import SectionHeader from './SectionHeader.vue'

export default {
  components: { SectionHeader },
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

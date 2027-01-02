<template>
  <v-navigation-drawer width="280">
    <SectionHeader />

    <v-divider></v-divider>

    <v-list density="compact" color="primary">
      <v-list-item :to="getHOALink('dashboard')" prepend-icon="mdi-view-dashboard" :title="$t('menu.dashboard')"></v-list-item>
      <template v-if="sections.length">
        <v-list-subheader>{{ $t('office.office') }}</v-list-subheader>
        <v-list-item v-for="key in sections" :key="key" :title="$t('office.' + key)" :prepend-icon="icons[key]"
          :active="$route.name === 'HOA Office' && ($route.query.section || sections[0]) === key"
          :to="{ name: 'HOA Office', params: { hoaid: $route.params.hoaid }, query: { section: key } }" />
        <v-divider class="my-2" />
      </template>
      <v-list-item :to="getHOALink('settings')" prepend-icon="mdi-cog" :title="$t('menu.settings')"></v-list-item>
      <v-list-item v-if="hasPlan" :to="getHOALink('plan')" prepend-icon="mdi-star-circle" :title="$t('plan.title')"></v-list-item>
      <v-list-item :to="'/help'" prepend-icon="mdi-help-circle" :title="$t('menu.help')"></v-list-item>
    </v-list>
  </v-navigation-drawer>
</template>
<script>
import { useAuthStore } from '@/store/auth'
import { support } from '@/services/support'
import ConnectorService from '@/services/ConnectorService'
import SectionHeader from './SectionHeader.vue'

export default {
  inject: ['organisation'],
  props: { sections: Array },
  components: { SectionHeader },
  data: () => ({
    icons: {
      inbox: 'mdi-inbox-outline', site: 'mdi-web',
      commercial: 'mdi-briefcase-outline', management: 'mdi-home-city-outline', team: 'mdi-account-group-outline',
      overview: 'mdi-chart-box-outline', mandate: 'mdi-file-sign', visit: 'mdi-calendar-check-outline',
      extra: 'mdi-clipboard-text-outline', dispute: 'mdi-scale-balance', fees: 'mdi-cash-multiple',
      workspace: 'mdi-domain', portfolio: 'mdi-account-group-outline'
    },
    hasPlan: false
  }),
  watch: {
    /** Only the owner of the organisation can order it, when there is one. */
    'organisation._id': {
      immediate: true,
      async handler (hoaid) {
        this.hasPlan = !!hoaid && !support.value && this.organisation.owner === useAuthStore().user?._id && await ConnectorService.callOrganisation(hoaid, 'get', '/plan').then(({ enabled }) => enabled, () => false)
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

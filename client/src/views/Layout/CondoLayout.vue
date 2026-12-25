<template>
  <v-app id="syncoop">
    <v-app-bar color="primary" flat>
      <v-app-bar-nav-icon class="hidden-lg-and-up" :title="$t('menu.open')" @click="drawer = !drawer"></v-app-bar-nav-icon>
      <v-container class="py-0 fill-height">
        <top-logo></top-logo>

        <v-spacer></v-spacer>

        <top-navbar v-if="authStore.status.loggedIn"></top-navbar>
      </v-container>
    </v-app-bar>
    <sidebar v-model="drawer"></sidebar>
    <v-main class="bg-grey-lighten-3">
      <v-container>
        <dashboard-content v-if="condo"> </dashboard-content>
      </v-container>
      <ErrorDisplay />
      <content-footer v-if="!$route.meta.hideFooter"></content-footer>
    </v-main>
  </v-app>
</template>

<script>
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import { useCondoStore } from '@/store/condo'
import Sidebar from './CondoSidebar.vue'
import TopLogo from './TopLogo.vue'
import TopNavbar from './UserTopNavbar.vue'
import ContentFooter from './ContentFooter.vue'
import DashboardContent from './Content.vue'
import ErrorDisplay from '@/components/ErrorDisplay.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  components: {
    Sidebar,
    TopLogo,
    TopNavbar,
    DashboardContent,
    ContentFooter,
    ErrorDisplay
  },
  data: () => ({
    condo: undefined,
    drawer: null // Opened on a large screen only
  }),
  computed: {
    ...mapStores(useAuthStore, useCondoStore)
  },
  mounted: function () {
    CondominiumService.getCondo(this.$route.params.condoid, true).then(
      (condo) => {
        this.condo = condo
        this.condoStore.changeCondo(condo)
      },
      UIService.showRestError
    )
  }
}
</script>

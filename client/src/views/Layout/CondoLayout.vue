<template>
  <v-app id="syncoop">
    <v-app-bar app color="primary" flat>
      <v-container class="py-0 fill-height">
        <top-logo></top-logo>

        <v-spacer></v-spacer>

        <top-navbar v-if="$store.state.auth.status.loggedIn"></top-navbar>
      </v-container>
    </v-app-bar>
    <sidebar></sidebar>
    <v-main class="grey lighten-3">
      <v-container>
        <dashboard-content v-if="condo"> </dashboard-content>
      </v-container>
      <v-snackbar v-model="showError">{{ latestError }}</v-snackbar>
      <content-footer v-if="!$route.meta.hideFooter"></content-footer>
    </v-main>
  </v-app>
</template>

<script>
import Sidebar from './CondoSidebar.vue'
import TopLogo from './TopLogo.vue'
import TopNavbar from './UserTopNavbar.vue'
import ContentFooter from './ContentFooter.vue'
import DashboardContent from './Content.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  components: {
    Sidebar,
    TopLogo,
    TopNavbar,
    DashboardContent,
    ContentFooter
  },
  data: () => ({
    condo: undefined,
    showError: false,
    latestError: null
  }),
  mounted: function () {
    CondominiumService.getCondo(this.$route.params.condoid, true).then(
      (condo) => {
        this.condo = condo
        this.$store.dispatch('condo/changeCondo', { condo: condo })
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  }
}
</script>

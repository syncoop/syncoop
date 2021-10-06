<template>
  <v-app id="syncoop">
    <v-app-bar
      app
      color="primary"
      flat
    >
      <v-container class="py-0 fill-height">
        <top-logo></top-logo>

        <v-spacer></v-spacer>

        <user-top-navbar v-if="$store.state.auth.status.loggedIn"></user-top-navbar>
        <top-navbar v-if="!$store.state.auth.status.loggedIn"></top-navbar>
      </v-container>
    </v-app-bar>

    <v-main class="grey lighten-3">
      <v-container>
        <dashboard-content> </dashboard-content>
      </v-container>
      <ErrorDisplay />
      <content-footer v-if="!$route.meta.hideFooter"></content-footer>
    </v-main>
  </v-app>
</template>

<script>
import TopLogo from './TopLogo.vue'
import TopNavbar from './TopNavbar.vue'
import UserTopNavbar from './UserTopNavbar.vue'
import ContentFooter from './ContentFooter.vue'
import DashboardContent from './Content.vue'
import ErrorDisplay from '@/components/ErrorDisplay.vue'

export default {
  components: {
    TopLogo,
    TopNavbar,
    UserTopNavbar,
    DashboardContent,
    ContentFooter,
    ErrorDisplay
  }
}
</script>
<style lang="scss" scoped>
  .md-app {
    height: 100vh;
    border: 1px solid rgba(#000, .12);
  }
</style>

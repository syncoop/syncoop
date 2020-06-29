<template>
  <div class="page-container">
    <md-app md-waterfall md-mode="fixed">
      <md-app-toolbar class="md-primary md-layout" v-if="$store.state.auth.status.loggedIn">
        <top-logo></top-logo>
        <user-top-navbar></user-top-navbar>
      </md-app-toolbar>
      <md-app-toolbar class="md-primary md-layout" v-if="!$store.state.auth.status.loggedIn">
        <div class="md-toolbar-row md-toolbar-offset">
          <top-logo></top-logo>
          <top-navbar></top-navbar>
        </div>
      </md-app-toolbar>

      <md-app-content>
        <div class="md-layout md-alignment-top-center">
          <dashboard-content> </dashboard-content>
        </div>
        <content-footer v-if="!$route.meta.hideFooter"></content-footer>
      </md-app-content>
    </md-app>
  </div>
</template>

<script>
import TopLogo from './TopLogo.vue'
import TopNavbar from './TopNavbar.vue'
import UserTopNavbar from './UserTopNavbar.vue'
import ContentFooter from './ContentFooter.vue'
import DashboardContent from './Content.vue'

export default {
  components: {
    TopLogo,
    TopNavbar,
    UserTopNavbar,
    DashboardContent,
    ContentFooter
  }
}
</script>
<style lang="scss" scoped>
  .md-app {
    height: 100vh;
    border: 1px solid rgba(#000, .12);
  }
</style>

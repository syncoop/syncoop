<template>
  <div class="page-container">
    <md-app md-waterfall md-mode="fixed">
      <md-app-toolbar class="md-primary md-layout">
        <top-logo></top-logo>
        <top-navbar></top-navbar>
      </md-app-toolbar>

      <md-app-drawer md-permanent="full">
        <sidebar></sidebar>
      </md-app-drawer>

      <md-app-content>
        <dashboard-content> </dashboard-content>
        <content-footer v-if="!$route.meta.hideFooter"></content-footer>
      </md-app-content>
    </md-app>
  </div>
</template>

<script>
import Sidebar from './CondoSidebar.vue'
import TopLogo from './TopLogo.vue'
import TopNavbar from './UserTopNavbar.vue'
import ContentFooter from './ContentFooter.vue'
import DashboardContent from './Content.vue'

export default {
  components: {
    Sidebar,
    TopLogo,
    TopNavbar,
    DashboardContent,
    ContentFooter
  }
}
</script>

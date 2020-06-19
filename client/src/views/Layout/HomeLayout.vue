<template>
  <div class="page-container">
    <md-app md-waterfall md-mode="fixed">
      <md-app-toolbar class="md-primary md-layout">
        <div class="md-toolbar-row md-toolbar-offset">
          <top-logo></top-logo>
          <top-navbar></top-navbar>
        </div>
      </md-app-toolbar>

      <md-app-content>
        <dashboard-content> </dashboard-content>
        <content-footer v-if="!$route.meta.hideFooter"></content-footer>
      </md-app-content>
    </md-app>
  </div>
</template>

<script>
import TopLogo from './TopLogo.vue'
import TopNavbar from './TopNavbar.vue'
import ContentFooter from './ContentFooter.vue'
import DashboardContent from './Content.vue'

export default {
  components: {
    TopLogo,
    TopNavbar,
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

<template>
  <v-app id="syncoop">
    <v-app-bar color="primary" flat>
      <v-app-bar-nav-icon v-if="$slots.sidebar" class="d-lg-none" :title="$t('menu.open')" @click="drawer = !drawer"></v-app-bar-nav-icon>
      <div class="app-bar" :class="{ 'app-bar-page': !$slots.sidebar }">
        <TopLogo />
        <v-spacer></v-spacer>
        <UserTopNavbar v-if="authStore.status.loggedIn" />
        <TopNavbar v-else />
      </div>
    </v-app-bar>
    <slot name="sidebar" :opened="drawer" :toggle="value => { drawer = value }"></slot>
    <v-main class="bg-grey-lighten-4">
      <div class="app-page">
        <v-container class="page-container">
          <slot></slot>
        </v-container>
        <ErrorDisplay />
        <ContentFooter v-if="!$route.meta.hideFooter" />
      </div>
    </v-main>
  </v-app>
</template>

<script>
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import ErrorDisplay from '@/components/ErrorDisplay.vue'
import ContentFooter from './ContentFooter.vue'
import TopLogo from './TopLogo.vue'
import TopNavbar from './TopNavbar.vue'
import UserTopNavbar from './UserTopNavbar.vue'

/** Frame of every page: the bar, an optional menu on the left, the content and the footer. */
export default {
  name: 'AppShell',
  components: {
    ContentFooter,
    ErrorDisplay,
    TopLogo,
    TopNavbar,
    UserTopNavbar
  },
  data: () => ({
    drawer: null // Opened on a large screen only
  }),
  computed: {
    ...mapStores(useAuthStore)
  }
}
</script>

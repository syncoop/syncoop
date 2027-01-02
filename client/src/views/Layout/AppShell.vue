<template>
  <v-app id="syncoop">
    <SupportBanner v-if="authStore.status.isAdmin" />
    <v-app-bar color="primary" flat :extended="mobileBreadcrumbs" extension-height="40">
      <v-app-bar-nav-icon v-if="$slots.sidebar" class="d-lg-none" :title="$t('menu.open')" @click="drawer = !drawer"></v-app-bar-nav-icon>
      <div class="app-bar" :class="{ 'app-bar-page': !$slots.sidebar }">
        <TopLogo />
        <Breadcrumbs v-if="$vuetify.display.mdAndUp || (!$slots.sidebar && !$vuetify.display.xs)" class="me-3" />
        <v-spacer></v-spacer>
        <slot name="search" />
        <UserTopNavbar v-if="authStore.status.loggedIn && !isDemo" />
        <TopNavbar v-else />
      </div>
      <v-progress-linear v-if="uiStore.loading" class="app-loading" indeterminate color="white" height="4" aria-hidden="true"></v-progress-linear>
      <template v-if="mobileBreadcrumbs" #extension>
        <Breadcrumbs />
      </template>
    </v-app-bar>
    <slot name="sidebar" :opened="drawer" :toggle="value => { drawer = value }"></slot>
    <v-main class="bg-grey-lighten-4">
      <div class="app-page">
        <div class="page-loading" role="status">
          <v-card v-if="isOpening" class="d-flex align-center ga-4 px-6 py-4" elevation="4"><v-progress-circular indeterminate color="primary" size="28" aria-hidden="true"></v-progress-circular>{{ $t('form.loading') }}</v-card>
        </div>
        <v-container class="page-container" :class="{ 'page-opening': isOpening }" :aria-busy="isOpening">
          <div v-if="isDemo" class="demo-banner d-flex flex-wrap align-center ga-3 rounded-lg pa-3 mb-4 bg-blue-lighten-5">
            <strong>Démo · Données fictives en lecture seule</strong>
            <select style="appearance:auto" class="pa-2 bg-white rounded" aria-label="Changer de profil" :value="isDemo" @change="changeDemo">
              <option value="copropriete">Copropriété</option>
              <option value="sci">SCI</option>
              <option value="location">Location en nom propre</option>
              <option value="mandataire">Mandataire immobilier</option>
              <option value="agence">Agence immobilière</option>
            </select>
            <v-spacer />
            <v-btn href="/register" color="primary" size="small">Créer mon espace</v-btn>
            <a href="/fr/" @click="leaveDemo">Quitter</a>
          </div>
          <slot></slot>
        </v-container>
        <ErrorDisplay />
        <ContentFooter v-if="!$route.meta.hideFooter" />
      </div>
    </v-main>
  </v-app>
</template>

<script>
import { profile } from '@/demo'
import SupportBanner from '@/components/SupportBanner.vue'
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import { useUIStore } from '@/store/ui'
import ErrorDisplay from '@/components/ErrorDisplay.vue'
import ContentFooter from './ContentFooter.vue'
import TopLogo from './TopLogo.vue'
import Breadcrumbs from './Breadcrumbs.vue'
import TopNavbar from './TopNavbar.vue'
import UserTopNavbar from './UserTopNavbar.vue'

/** Frame of every page: the bar, an optional menu on the left, the content and the footer. It shows when something is loading. */
export default {
  name: 'AppShell',
  provide () {
    return {
      tourDrawer: open => {
        if (this.$vuetify.display.mobile) this.drawer = open
      }
    }
  },
  components: {
    SupportBanner,
    ContentFooter,
    Breadcrumbs,
    ErrorDisplay,
    TopLogo,
    TopNavbar,
    UserTopNavbar
  },
  data: () => ({
    isDemo: profile,
    drawer: null // Opened on a large screen only
  }),
  computed: {
    ...mapStores(useAuthStore, useUIStore),
    mobileBreadcrumbs () {
      return !!this.$slots.sidebar && this.$vuetify.display.smAndDown
    },
    isOpening () {
      return this.uiStore.loading && this.uiStore.opening
    }
  },
  methods: {
    changeDemo (event) { location.assign('/demo/' + event.target.value) },
    leaveDemo () { sessionStorage.removeItem('syncoop-demo-expiry') }
  },
  watch: {
    'authStore.expired' (expired) {
      if (expired && this.$route.meta.requiresAuth) {
        this.$router.replace({ path: '/login', query: { redirect: this.$route.fullPath } })
      }
    }
  }
}
</script>

<style scoped>
.app-loading {
  position: absolute;
  top: auto;
  bottom: 0;
  left: 0;
}

/* It takes no place, and stays in the middle of the screen when the page scrolls */
.page-loading {
  position: sticky;
  top: 40vh;
  z-index: 5;
  height: 0;
  display: flex;
  justify-content: center;
}

.page-loading > * {
  height: fit-content;
}

.page-opening {
  opacity: 0.4;
  transition: opacity 0.2s;
}
</style>

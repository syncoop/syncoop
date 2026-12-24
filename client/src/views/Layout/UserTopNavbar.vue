<template>
  <span>
    <v-btn v-if="showAdminBoard" @click="$router.push('/admin/dashboard')" icon variant="text">
      <v-icon>mdi-shield-edit</v-icon>
    </v-btn>

    <v-btn @click="$router.push('/user/dashboard')" icon variant="text">
      <v-icon>mdi-view-dashboard</v-icon>
    </v-btn>

    <v-btn @click="$router.push('/user/notifications')" icon variant="text">
      <v-badge :content="notifscount" :model-value="notifscount > 0">
        <v-icon>mdi-bell</v-icon>
      </v-badge>
    </v-btn>

    <v-btn @click="$router.push('/user/profile')" icon variant="text">
      <v-icon>mdi-account</v-icon>
    </v-btn>

    <v-btn @click.prevent="logOut" icon variant="text">
      <v-icon>mdi-power</v-icon>
    </v-btn>

    <LocalChanger />
  </span>
</template>

<script>
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import LocalChanger from '@/components/LocalChanger.vue'
import NotificationService from '@/services/NotificationService'
import UIService from '@/services/UIService'

export default {
  data: () => ({
    notifscount: 0
  }),
  computed: {
    ...mapStores(useAuthStore),
    currentUser () {
      return this.authStore.user
    },
    showAdminBoard () {
      return this.authStore.status.isAdmin
    }
  },
  mounted: function () {
    NotificationService.getNotifications().then((notifs) => {
      this.notifscount = notifs.length
    },
    UIService.showRestError)
  },
  methods: {
    logOut () {
      this.authStore.logout()
      this.$router.push('/')
    }
  },
  components: {
    LocalChanger
  }
}
</script>

<style lang="css"></style>

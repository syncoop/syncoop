<template>
  <span>
    <v-btn v-if="showAdminBoard" href="#/admin" icon>
      <v-icon>admin_panel_settings</v-icon>
    </v-btn>

    <v-btn @click="$router.push('/user/dashboard')" icon>
      <v-icon>mdi-view-dashboard</v-icon>
    </v-btn>

    <v-btn @click="$router.push('/user/notifications')" icon>
      <v-badge :content="notifscount" :value="notifscount">
        <v-icon>mdi-bell</v-icon>
      </v-badge>
    </v-btn>

    <v-btn @click="$router.push('/user/profile')" icon>
      <v-icon>mdi-account</v-icon>
    </v-btn>

    <v-btn @click.prevent="logOut" icon>
      <v-icon>mdi-power</v-icon>
    </v-btn>

    <LocalChanger />
  </span>
</template>

<script>
import LocalChanger from '@/components/LocalChanger.vue'
import NotificationService from '@/services/NotificationService'

export default {
  data: () => ({
    notifscount: 0
  }),
  computed: {
    currentUser () {
      return this.$store.state.auth.user
    },
    showAdminBoard () {
      if (this.currentUser && this.currentUser.roles) {
        return this.currentUser.roles.includes('ROLE_ADMIN')
      }

      return false
    }
  },
  mounted: function () {
    NotificationService.getNotifications().then((notifs) => {
      this.notifscount = notifs.length
    })
  },
  methods: {
    logOut () {
      this.$store.dispatch('auth/logout')
      this.$router.push('/')
    }
  },
  components: {
    LocalChanger
  }
}
</script>

<style lang="css"></style>

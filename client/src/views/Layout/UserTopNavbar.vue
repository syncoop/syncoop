<template>
  <div class="md-layout-item md-layout md-alignment-center-right">
    <md-link v-if="showAdminBoard" href="#/admin">
      <md-icon>admin_panel_settings</md-icon>
    </md-link>

    <md-button class="md-icon-button" href="/user/dashboard">
      <md-icon>dashboard</md-icon>
    </md-button>

    <md-badge md-content="5">
      <md-button class="md-icon-button" href="#/notifications">
       <md-icon>notifications</md-icon>
      </md-button>
    </md-badge>

    <md-button class="md-icon-button" href="/user/profile">
      <md-icon>person</md-icon>
    </md-button>

    <md-button class="md-icon-button" href @click.prevent="logOut">
      <md-icon>close</md-icon>
    </md-button>

    <LocalChanger />
  </div>
</template>

<script>
import LocalChanger from '@/components/LocalChanger.vue'

export default {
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

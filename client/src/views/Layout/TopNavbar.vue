<template>
  <div class="md-layout-item md-layout md-alignment-center-right">
    <md-button class="md-button" @click="$router.push('/')">
      {{ $t('menu.home') }}
    </md-button>

    <md-button class="md-button" @click="$router.push('/login')">
      {{ $t('menu.login') }}
    </md-button>

    <md-button class="md-button" @click="$router.push('/register')">
      {{ $t('menu.register') }}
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
      this.$router.push('/login')
    }
  },
  components: {
    LocalChanger
  }
}
</script>

<style lang="css"></style>

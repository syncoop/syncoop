<template>
  <span>
    <v-btn @click="$router.push('/')" text>
      {{ $t('menu.home') }}
    </v-btn>

    <v-btn @click="$router.push('/login')" text>
      {{ $t('menu.login') }}
    </v-btn>

    <v-btn @click="$router.push('/register')" text>
      {{ $t('menu.register') }}
    </v-btn>

    <LocalChanger />
  </span>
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

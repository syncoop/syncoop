<template>
  <div class="d-flex align-center flex-shrink-0">
    <v-btn @click="$router.push('/')" variant="text" class="d-none d-sm-inline-flex">
      {{ $t('menu.home') }}
    </v-btn>

    <v-btn @click="$router.push('/login')" variant="text">
      {{ $t('menu.login') }}
    </v-btn>

    <v-btn @click="$router.push('/register')" variant="text">
      {{ $t('menu.register') }}
    </v-btn>

    <LocalChanger />
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import LocalChanger from '@/components/LocalChanger.vue'

export default {
  computed: {
    ...mapStores(useAuthStore)
  },
  methods: {
    logOut () {
      this.authStore.logout()
      this.$router.push('/login')
    }
  },
  components: {
    LocalChanger
  }
}
</script>

<style lang="css"></style>

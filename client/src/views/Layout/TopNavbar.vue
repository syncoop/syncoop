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

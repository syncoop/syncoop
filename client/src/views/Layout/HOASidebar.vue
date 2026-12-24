<template>
  <v-navigation-drawer>
    <v-list-item :title="$t('hoa.title')"></v-list-item>

    <v-divider></v-divider>

    <v-list density="compact">
      <v-list-item @click="$router.push(getHOALink('dashboard'))" prepend-icon="mdi-view-dashboard" :title="$t('menu.dashboard')"></v-list-item>
      <v-list-item @click="$router.push(getHOALink('settings'))" prepend-icon="mdi-cog" :title="$t('menu.settings')"></v-list-item>
      <v-list-item @click="$router.push('/help')" prepend-icon="mdi-help-circle" :title="$t('menu.help')"></v-list-item>
    </v-list>
  </v-navigation-drawer>
</template>
<script>
export default {
  methods: {
    getHOALink (sublink) {
      return '/hoa/' + this.$route.params.hoaid + '/' + sublink
    }
  }
}
</script>

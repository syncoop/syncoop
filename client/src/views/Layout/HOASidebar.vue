<template>
  <v-navigation-drawer absolute>
    <v-list-item>
      <v-list-item-content>
        <v-list-item-title>{{ $t('hoa.title') }}</v-list-item-title>
      </v-list-item-content>
    </v-list-item>

    <v-divider></v-divider>

    <v-list dense>
      <v-list-item link @click="$router.push(getHOALink('dashboard'))">
        <v-list-item-icon>
          <v-icon>dashboard</v-icon>
        </v-list-item-icon>
        <v-list-item-content>
          <v-list-item-title>{{ $t('menu.dashboard') }}</v-list-item-title>
        </v-list-item-content>
      </v-list-item>

      <v-list-item link @click="$router.push(getHOALink('condominiums'))">
        <v-list-item-icon>
          <v-icon>location_city</v-icon>
        </v-list-item-icon>
        <v-list-item-content>
          <v-list-item-title>{{ $t('menu.condominiums') }}</v-list-item-title>
        </v-list-item-content>
      </v-list-item>

      <v-list-item link @click="$router.push(getHOALink('settings'))">
        <v-list-item-icon>
          <v-icon>settings</v-icon>
        </v-list-item-icon>
        <v-list-item-content>
          <v-list-item-title>{{ $t('menu.settings') }}</v-list-item-title>
        </v-list-item-content>
      </v-list-item>

      <v-list-item link @click="$router.push('/help')">
        <v-list-item-icon>
          <v-icon>help</v-icon>
        </v-list-item-icon>
        <v-list-item-content>
          <v-list-item-title>{{ $t('menu.help') }}</v-list-item-title>
        </v-list-item-content>
      </v-list-item>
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

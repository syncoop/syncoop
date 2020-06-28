<template>
  <div>
    <md-toolbar class="md-transparent" md-elevation="0">
      {{ $t('hoa.title') }}
    </md-toolbar>

    <md-list>
      <md-list-item :to="getHOALink('dashboard')">
        <md-icon>dashboard</md-icon>
        <span class="md-list-item-text">{{ $t('menu.dashboard') }}</span>
      </md-list-item>

      <md-list-item :to="getHOALink('condominiums')">
        <md-icon>location_city</md-icon>
        <span class="md-list-item-text">{{ $t('menu.condominiums') }}</span>
      </md-list-item>

      <md-list-item :to="getHOALink('settings')">
        <md-icon>settings</md-icon>
        <span class="md-list-item-text">{{ $t('menu.settings') }}</span>
      </md-list-item>

      <md-list-item to="/help">
        <md-icon>help</md-icon>
        <span class="md-list-item-text">{{ $t('menu.help') }}</span>
      </md-list-item>
    </md-list>
  </div>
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

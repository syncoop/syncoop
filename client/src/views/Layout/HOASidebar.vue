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

      <md-list-item :to="getHOALink('details')">
        <md-icon>edit_location</md-icon>
        <span class="md-list-item-text">{{ $t('menu.hoadetails') }}</span>
      </md-list-item>

      <md-list-item :to="getHOALink('tasks')">
        <md-icon>content_paste</md-icon>
        <span class="md-list-item-text">{{ $t('menu.tasks') }}</span>
      </md-list-item>

      <md-list-item :to="getHOALink('documents')">
        <md-icon>library_books</md-icon>
        <span class="md-list-item-text">{{ $t('menu.documents') }}</span>
      </md-list-item>

      <md-list-item :to="getHOALink('accounting')">
        <md-icon>account_balance</md-icon>
        <span class="md-list-item-text">{{ $t('menu.accounting') }}</span>
      </md-list-item>

      <md-list-item :to="getHOALink('messages')">
        <md-icon>message</md-icon>
        <span class="md-list-item-text">{{ $t('menu.messages') }}</span>
      </md-list-item>

      <md-list-item :to="getHOALink('contacts')">
        <md-icon>contacts</md-icon>
        <span class="md-list-item-text">{{ $t('menu.contacts') }}</span>
      </md-list-item>

      <md-list-item :to="getHOALink('notifications')">
        <md-icon>notifications</md-icon>
        <span class="md-list-item-text">{{ $t('menu.notifications') }}</span>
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

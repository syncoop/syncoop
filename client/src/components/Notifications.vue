<template>
  <md-list class="md-triple-line">
    <div v-for="notif in notifications" :key="notif._id">
      <md-list-item>
        <md-icon>{{ notif.icon }}</md-icon>

        <div class="md-list-item-text" @click="markAsRead(notif._id, notif.route)">
          <span v-if="!notif.read"><strong>{{ $t(notif.title) }}</strong></span>
          <span v-if="notif.read">{{ $t(notif.title) }}</span>
          <span>{{ notif.label }}</span>
          <p>{{ new Date(notif.created).toLocaleString() }}<br />{{ $t(notif.description) }}</p>
        </div>

        <md-button class="md-icon-button md-list-action" @click="remove(notif)">
          <md-icon class="md-primary">delete_sweep</md-icon>
        </md-button>
      </md-list-item>
      <md-divider class="md-inset"></md-divider>
    </div>
  </md-list>
</template>
<script>
import NotificationService from '@/services/NotificationService'

export default {
  name: 'Notifications',
  props: ['notifications'],
  methods: {
    markAsRead (notifid, route) {
      NotificationService.markAsRead(notifid)
      if (route) {
        this.$router.push(route)
      }
    },
    remove (notif) {
      NotificationService.remove(notif._id).then(
        (removal) => {
          const index = this.notifications.indexOf(notif)
          if (index > -1) {
            this.notifications.splice(index, 1)
          }
        }
      )
    }
  }
}
</script>

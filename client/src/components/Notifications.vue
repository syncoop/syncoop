<template>
  <v-card v-if="notifications?.length === 0"><v-card-text>{{ $t('home.no_notification') }}</v-card-text></v-card>
  <v-list v-else lines="three">
    <div v-for="notif in notifications" :key="notif._id">
      <v-list-item>
        <template v-slot:prepend>
          <v-icon color="primary" :icon="'mdi-' + notif.icon"></v-icon>
        </template>

        <div @click="markAsRead(notif._id, notif.route)">
          <v-list-item-title>
            <span v-if="!notif.read"><strong>{{ $t(notif.title) }}</strong></span>
            <span v-if="notif.read">{{ $t(notif.title) }}</span>
            <span> - {{ notif.label }}</span>
          </v-list-item-title>
          <v-list-item-subtitle>
            <p>{{ $datetime(notif.created) }}<br />{{ $t(notif.description) }}</p>
          </v-list-item-subtitle>
        </div>

        <template v-slot:append>
          <v-btn @click="remove(notif)" icon variant="text">
            <v-icon>mdi-delete-sweep</v-icon>
          </v-btn>
        </template>
      </v-list-item>
      <v-divider inset></v-divider>
    </div>
  </v-list>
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

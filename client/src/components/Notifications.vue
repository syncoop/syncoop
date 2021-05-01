<template>
  <v-list three-line>
    <div v-for="notif in notifications" :key="notif._id">
      <v-list-item>
        <v-list-item-avatar>
          <v-icon color="primary">
            mdi-{{ notif.icon }}
          </v-icon>
        </v-list-item-avatar>

        <v-list-item-content @click="markAsRead(notif._id, notif.route)">
          <v-list-item-title>
            <span v-if="!notif.read"><strong>{{ $t(notif.title) }}</strong></span>
            <span v-if="notif.read">{{ $t(notif.title) }}</span>
            <span> - {{ notif.label }}</span>
          </v-list-item-title>
          <v-list-item-subtitle>
            <p>{{ new Date(notif.created).toLocaleString() }}<br />{{ $t(notif.description) }}</p>
          </v-list-item-subtitle>
        </v-list-item-content>

        <v-list-item-action>
          <v-btn @click="remove(notif)" icon>
            <v-icon>mdi-delete-sweep</v-icon>
          </v-btn>
        </v-list-item-action>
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

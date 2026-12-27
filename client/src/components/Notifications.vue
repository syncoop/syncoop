<template>
  <v-card v-if="notifications?.length === 0"><v-card-text>{{ $t('home.no_notification') }}</v-card-text></v-card>
  <template v-else>
    <div v-if="hasUnread" class="d-flex justify-end mb-2">
      <v-btn variant="text" color="primary" prepend-icon="mdi-check-all" :loading="sending" @click="markAllAsRead">{{ $t('home.read_all') }}</v-btn>
    </div>
    <v-list lines="three">
      <div v-for="notif in notifications" :key="notif._id">
        <v-list-item>
          <template v-slot:prepend>
            <v-icon color="primary" :icon="'mdi-' + notif.icon"></v-icon>
          </template>

          <div @click="markAsRead(notif)">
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
</template>
<script>
import { mapStores } from 'pinia'
import { useNotificationStore } from '@/store/notification'
import NotificationService from '@/services/NotificationService'
import UIService from '@/services/UIService'

export default {
  name: 'Notifications',
  // Without condominium, these are all the ones of the user
  props: ['notifications', 'condoid'],
  data: () => ({
    sending: false
  }),
  computed: {
    ...mapStores(useNotificationStore),
    hasUnread () {
      return this.notifications.some(({ read }) => !read)
    }
  },
  methods: {
    /** Then the number at the top of the page follows. */
    async change (action) {
      try {
        await action()
        await this.notificationStore.refresh()
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    markAsRead (notif) {
      if (!notif.read) {
        this.change(async () => {
          await NotificationService.markAsRead(notif._id)
          notif.read = true
        })
      }
      if (notif.route) {
        this.$router.push(notif.route)
      }
    },
    async markAllAsRead () {
      this.sending = true
      await this.change(async () => {
        await NotificationService.markAllAsRead(this.condoid)
        this.notifications.forEach(notif => { notif.read = true })
      })
      this.sending = false
    },
    remove (notif) {
      this.change(async () => {
        await NotificationService.remove(notif._id)
        const index = this.notifications.indexOf(notif)
        if (index > -1) {
          this.notifications.splice(index, 1)
        }
      })
    }
  }
}
</script>

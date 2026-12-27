import { defineStore } from 'pinia'
import NotificationService from '@/services/NotificationService'

/** Number of unread notifications, shown on every page. */
export const useNotificationStore = defineStore('notification', {
  state: () => ({
    unread: 0
  }),
  actions: {
    async refresh () {
      this.unread = (await NotificationService.getNotifications()).length
    }
  }
})

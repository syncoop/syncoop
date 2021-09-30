<template>
  <div class="md-layout-item md-size-60 md-small-size-100">
    <div class="md-title">{{ $t('user.notifications.title') }}</div>

    <Notifications :notifications="notifications" />

    <md-snackbar :md-active.sync="showError">{{ latestError }}</md-snackbar>
  </div>
</template>
<script>
import Notifications from '../../components/Notifications.vue'
import NotificationService from '@/services/NotificationService'

export default {
  name: 'UserNotifications',
  components: {
    Notifications
  },
  data: () => ({
    notifications: [],
    showError: false,
    latestError: null
  }),
  mounted: function () {
    NotificationService.getNotifications(true).then(
      (notifications) => {
        this.notifications = notifications
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  }
}
</script>

<template>
  <div>
    <div class="md-title">{{ $t('condo.notifications') }}</div>

    <Notifications v-if="notifications && notifications.length > 0" :notifications="notifications" />

    <md-snackbar :md-active.sync="showError">{{ latestError }}</md-snackbar>
  </div>
</template>
<script>
import Notifications from '../../components/Notifications.vue'
import NotificationService from '@/services/NotificationService'

export default {
  name: 'CondoNotifications',
  components: {
    Notifications
  },
  data: () => ({
    notifications: [],
    showError: false,
    latestError: null
  }),
  mounted: function () {
    NotificationService.getCondoNotifications(this.$route.params.condoid, true).then(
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

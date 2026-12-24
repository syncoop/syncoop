<template>
  <div>
    <div class="text-title-large">{{ $t('user.notifications.title') }}</div>

    <Notifications :notifications="notifications" />
  </div>
</template>
<script>
import Notifications from '../../components/Notifications.vue'
import NotificationService from '@/services/NotificationService'
import UIService from '@/services/UIService'

export default {
  name: 'UserNotifications',
  components: {
    Notifications
  },
  data: () => ({
    notifications: []
  }),
  mounted: function () {
    NotificationService.getNotifications(true).then(
      (notifications) => {
        this.notifications = notifications
      },
      UIService.showRestError
    )
  }
}
</script>

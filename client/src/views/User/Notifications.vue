<template>
  <div>
    <h3 class="text-headline-large mb-5">{{ $t('user.notifications.title') }}</h3>

    <Notifications v-if="notifications" :notifications="notifications" />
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
    notifications: undefined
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

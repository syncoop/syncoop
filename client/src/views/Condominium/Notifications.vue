<template>
  <div>
    <div class="text-title-large">{{ $t('condo.notifications') }}</div>

    <Notifications v-if="notifications && notifications.length > 0" :notifications="notifications" />
  </div>
</template>
<script>
import Notifications from '../../components/Notifications.vue'
import NotificationService from '@/services/NotificationService'
import UIService from '@/services/UIService'

export default {
  name: 'CondoNotifications',
  components: {
    Notifications
  },
  data: () => ({
    notifications: []
  }),
  mounted: function () {
    NotificationService.getCondoNotifications(this.$route.params.condoid, true).then(
      (notifications) => {
        this.notifications = notifications
      },
      UIService.showRestError
    )
  }
}
</script>

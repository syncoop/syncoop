<template>
  <div>
    <h3 class="text-headline-large mb-5">{{ $t('condo.notifications') }}</h3>

    <Notifications v-if="notifications" :notifications="notifications" :condoid="$route.params.condoid" />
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
    notifications: undefined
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

<template>
  <div class="w-100">
    <h3 class="text-headline-large mb-5">{{ $t('agenda.title') }}</h3>
    <CalendarServer />
    <h4 class="text-title-large">{{ $t('agenda.send') }}</h4>
    <ConnectorAccounts own kind="agenda" />
  </div>
</template>

<script>
import CalendarServer from '@/components/CalendarServer.vue'
import ConnectorAccounts from '@/components/ConnectorAccounts.vue'

export default {
  name: 'UserCalendar',
  components: {
    CalendarServer,
    ConnectorAccounts
  }
}
</script>

<template>
  <div class="w-100">
    <h3 class="text-headline-large mb-5">{{ $t('drive.title') }}</h3>
    <ConnectorAccounts own kind="drive" />
  </div>
</template>

<script>
import ConnectorAccounts from '@/components/ConnectorAccounts.vue'

export default {
  name: 'UserDrive',
  components: {
    ConnectorAccounts
  }
}
</script>

<template>
  <div class="w-100">
    <h3 class="text-headline-large mb-5">{{ $t('drive.title') }}</h3>
    <ConnectorAccounts own kind="drive" />
    <VaultPanel />
  </div>
</template>

<script>
import VaultPanel from '@/components/VaultPanel.vue'
import ConnectorAccounts from '@/components/ConnectorAccounts.vue'

export default {
  name: 'UserDrive',
  components: {
    VaultPanel,
    ConnectorAccounts
  }
}
</script>

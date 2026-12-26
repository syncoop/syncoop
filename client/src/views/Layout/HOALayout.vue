<template>
  <AppShell>
    <template v-slot:sidebar="{ opened, toggle }">
      <Sidebar :model-value="opened" @update:model-value="toggle" />
    </template>
    <DashboardContent />
  </AppShell>
</template>

<script>
import AppShell from './AppShell.vue'
import DashboardContent from './Content.vue'
import Sidebar from './HOASidebar.vue'

export default {
  components: {
    AppShell,
    DashboardContent,
    Sidebar
  }
}
</script>

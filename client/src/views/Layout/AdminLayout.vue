<template>
  <AppShell>
    <template #sidebar="{ opened, toggle }">
      <v-navigation-drawer :model-value="opened" width="280" @update:model-value="toggle">
        <v-list density="compact">
          <v-list-item to="/user/dashboard" prepend-icon="mdi-arrow-left" :title="$t('menu.my_dashboard')" class="text-primary" />
        </v-list>
        <v-divider />
        <v-list density="compact" color="primary">
          <v-list-item v-for="[page, icon, title] in pages" :key="page" :to="'/admin/' + page"
            :prepend-icon="'mdi-' + icon" :title="$t(title)" :active="page === active" />
        </v-list>
      </v-navigation-drawer>
    </template>
    <DashboardContent />
  </AppShell>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppShell from './AppShell.vue'
import DashboardContent from './Content.vue'

const route = useRoute()
const pages = [
  ['dashboard', 'shield-account', 'admin.title'],
  ['organisations', 'account-group', 'hoa.title'],
  ['audit', 'clipboard-text-clock-outline', 'auditLog.title'],
  ['monitor', 'monitor-dashboard', 'ops.monitor'],
  ['backups', 'backup-restore', 'ops.backups'],
  ['plan', 'star-circle', 'ops.subscriptions'],
  ['usage', 'gauge', 'ops.usage'],
  ['support', 'lifebuoy', 'ops.support']
]
const active = computed(() => pages.find(([page]) => route.path.split('/')[2] === page)?.[0] || 'dashboard')
</script>

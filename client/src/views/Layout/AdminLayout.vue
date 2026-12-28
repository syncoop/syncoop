<template>
  <AppShell>
    <template #sidebar="{ opened, toggle }">
      <v-navigation-drawer :model-value="opened" width="280" @update:model-value="toggle">
        <v-list density="compact">
          <v-list-item to="/user/dashboard" prepend-icon="mdi-arrow-left" :title="$t('menu.my_dashboard')" class="text-primary" />
        </v-list>
        <v-divider />
        <v-list density="compact" color="primary">
          <v-list-item to="/admin/dashboard" prepend-icon="mdi-shield-account" :title="$t('admin.title')"
            :active="!['Admin Organisations', 'Admin Audit'].includes($route.name)" />
          <v-list-item to="/admin/organisations" prepend-icon="mdi-account-group" :title="$t('hoa.title')" />
          <v-list-item to="/admin/audit" prepend-icon="mdi-clipboard-text-clock-outline" :title="$t('auditLog.title')" />
        </v-list>
      </v-navigation-drawer>
    </template>
    <DashboardContent />
  </AppShell>
</template>

<script setup>
import AppShell from './AppShell.vue'
import DashboardContent from './Content.vue'
</script>

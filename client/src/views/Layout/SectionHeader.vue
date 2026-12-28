<template>
  <v-list density="compact" class="pb-0">
    <v-list-item to="/user/dashboard" prepend-icon="mdi-arrow-left" :title="$t('menu.my_dashboard')" class="text-primary" />
    <div v-if="section" class="d-flex align-center ga-3 pa-4">
      <OrganisationIcon v-if="section.hoa" :hoa="section.hoa" :size="38" />
      <v-avatar v-else size="38" color="primary" variant="tonal" :icon="section.icon" />
      <div class="identity">
        <div class="text-body-small text-medium-emphasis">{{ section.type }}</div>
        <div class="text-title-medium">{{ section.name }}</div>
        <router-link v-if="section.parent" class="text-body-small text-primary" :to="section.parent.to">
          {{ section.parent.title }}
        </router-link>
      </div>
    </div>
  </v-list>
</template>

<script>
import OrganisationIcon from '@/components/OrganisationIcon.vue'

export default {
  components: { OrganisationIcon },
  inject: ['section']
}
</script>

<style scoped>
.identity {
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>

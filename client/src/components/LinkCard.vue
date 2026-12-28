<template>
  <v-card class="link-card">
    <slot name="media" :to="to"></slot>
    <div class="link-card-content">
      <div class="link-card-text">
        <v-card-title class="text-wrap"><slot name="title">{{ title }}</slot></v-card-title>
        <v-card-text v-if="text || $slots.default"><slot>{{ text }}</slot></v-card-text>
      </div>
      <!-- Same link as the button below, so the keyboard and the screen readers skip it -->
      <router-link v-if="icon && to" class="link-card-icon ma-4" :to="to" tabindex="-1" aria-hidden="true"><slot name="icon"><v-icon color="primary" size="48" :icon="icon"></v-icon></slot></router-link>
      <v-icon v-else-if="icon" class="ma-4" color="primary" size="48" :icon="icon"></v-icon>
    </div>
    <v-card-actions v-if="to || $slots.actions" class="flex-wrap">
      <v-btn v-if="to" color="primary" variant="text" @click="$router.push(to)">{{ action || $t('form.view') }}</v-btn>
      <slot name="actions"></slot>
    </v-card-actions>
  </v-card>
</template>

<script>
/** Card of a dashboard, which opens a page. To be used in an element with the class `card-grid`. */
export default {
  name: 'LinkCard',
  props: ['title', 'text', 'icon', 'to', 'action']
}
</script>

<style scoped>
.link-card {
  display: flex;
  flex-direction: column;
}

.link-card-content {
  display: flex;
  justify-content: space-between;
  flex: 1;
}

.link-card-icon {
  align-self: flex-start;
  line-height: 1;
  text-decoration: none;
}

.link-card-icon:hover {
  opacity: 0.7;
}

.link-card-text {
  min-width: 0;
}
</style>

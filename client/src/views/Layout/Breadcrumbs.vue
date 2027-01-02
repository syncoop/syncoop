<template>
  <nav v-if="crumbs.length" :aria-label="$t('menu.breadcrumb')" class="trail">
    <template v-for="(item, index) in crumbs" :key="index">
      <v-icon v-if="index" size="18" class="opacity-70" aria-hidden="true">mdi-chevron-right</v-icon>
      <component :is="item.to ? 'router-link' : 'span'" :to="item.to" :title="item.title" class="crumb"
        :aria-current="item.to ? undefined : 'page'" :class="{ 'font-weight-bold': !item.to }">
        <v-icon v-if="item.icon" :icon="item.icon" size="18" aria-hidden="true" />
        <span class="text-truncate">{{ item.title }}</span>
      </component>
    </template>
  </nav>
</template>

<script>
export default {
  inject: { section: { default: null } },
  computed: {
    crumbs () {
      const pages = this.$route.matched.filter(record => record.meta.breadCrumb)
      const items = []
      if (this.section) {
        const { name, icon, to, parent } = this.section
        const dashboard = this.$route.path === to
        // When the drawer is collapsed, keep only the current page and its immediate parent.
        const full = this.$vuetify.display.lgAndUp
        if (full || (dashboard && !parent)) {
          items.push({ title: this.$t('menu.my_dashboard'), to: '/user/dashboard' })
        }
        if (parent && (full || dashboard)) items.push(parent)
        if (dashboard) return [...items, { title: name, icon }]
        items.push({ title: name, icon, to })
        pages.shift()
      }
      return items.concat(pages.map((record, idx) => ({
        title: this.$t(this.section?.hoa?.profile === 'professional' && record.meta.managedTitle
          ? record.meta.managedTitle : record.meta.breadCrumb),
        to: idx === pages.length - 1 ? undefined : record.path.replace(/:(\w+)/g, (_, param) => this.$route.params[param])
      })))
    }
  }
}
</script>

<style scoped>
.trail, .crumb {
  display: flex;
  align-items: center;
  min-width: 0;
  gap: 8px;
}

.trail {
  flex: 0 1 auto;
  margin-inline-start: 24px;
  padding-inline-start: 24px;
  border-inline-start: 1px solid rgb(255 255 255 / 40%);
  font-size: 0.9375rem;
  line-height: 28px;
}

.crumb {
  color: inherit;
  text-decoration: none;
}

a.crumb:hover, a.crumb:focus-visible {
  text-decoration: underline;
  text-underline-offset: 4px;
}

@media (max-width: 959px) {
  .trail {
    margin: 0;
    padding: 0 16px;
    border: 0;
    font-size: 0.875rem;
  }
}
</style>

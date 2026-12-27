<template>
  <div class="d-flex align-center top-logo">
    <router-link to="/" class="top-logo-link d-flex" :title="uiStore.calm ? $t('home.calm') : undefined">
      <img src="../../assets/img/logo_48x.png" alt="Syncoop" height="48" class="top-logo-image d-none d-sm-block">
      <img src="../../assets/img/logo_icon.png" alt="Syncoop" height="36" class="top-logo-image d-sm-none">
      <!-- The halo of the house, once everything is done -->
      <svg v-if="uiStore.calm" class="top-logo-halo" viewBox="0 0 37 10" aria-hidden="true"><ellipse cx="18.5" cy="5" rx="15" ry="4"></ellipse></svg>
    </router-link>
    <v-breadcrumbs divider=">" :items="crumbs" class="d-none d-sm-flex py-0"></v-breadcrumbs>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useUIStore } from '@/store/ui'

export default {
  computed: {
    ...mapStores(useUIStore),
    crumbs: function () {
      const pages = this.$route.matched.filter(record => record.meta.breadCrumb)
      return pages.map((record, idx) => {
        const current = idx === pages.length - 1
        return {
          title: this.$t(record.meta.breadCrumb),
          disabled: current,
          // Only the parameters of this page, such as :condoid
          to: current ? undefined : record.path.replace(/:(\w+)/g, (_, param) => this.$route.params[param])
        }
      })
    }
  }
}
</script>

<style scoped>
.top-logo-link {
  position: relative;
}

/* Over the one of the image, which is smaller on a phone */
.top-logo-halo {
  position: absolute;
  top: 0;
  left: 0;
  width: 37px;
  overflow: visible;
  fill: none;
  stroke: #ffd54f;
  stroke-width: 2;
  filter: drop-shadow(0 0 3px #ffd54f);
  animation: halo 1.5s ease-out;
}

@media (max-width: 599.98px) {
  .top-logo-halo {
    left: 3.5px;
    width: 28px;
  }
}

@keyframes halo {
  0% { opacity: 0; }
  40% { opacity: 1; stroke-width: 3; }
  100% { opacity: 1; stroke-width: 2; }
}

@media (prefers-reduced-motion: reduce) {
  .top-logo-halo {
    animation: none;
  }
}
</style>

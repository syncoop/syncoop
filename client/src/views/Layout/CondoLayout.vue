<template>
  <AppShell>
    <template #search>
      <OfficeSearch v-if="section && parent?.profile === 'professional'" :key="parent._id" :hoa="parent._id" compact />
      <CondoSearch v-if="section && !isDemo" :key="condoStore.id" />
    </template>
    <template v-slot:sidebar="{ opened, toggle }">
      <Sidebar :model-value="opened" @update:model-value="toggle" />
    </template>
    <DashboardContent v-if="section && !writeDenied" />
  </AppShell>
</template>

<script>
import { demo, profile } from '@/demo'
import { computed } from 'vue'
import { getEntityIcon, getEntityLabel } from '@/utils/sci'
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import AppShell from './AppShell.vue'
import DashboardContent from './Content.vue'
import Sidebar from './CondoSidebar.vue'
import OfficeSearch from '../HOA/OfficeSearch.vue'
import CondoSearch from './CondoSearch.vue'

export default {
  components: {
    AppShell,
    OfficeSearch,
    CondoSearch,
    DashboardContent,
    Sidebar
  },
  data: () => ({ loaded: false, parent: null, isDemo: !!profile }),
  provide () {
    return { parentHOA: computed(() => this.parent), section: computed(() => this.section) }
  },
  computed: {
    ...mapStores(useCondoStore),
    writeDenied () {
      return !!this.section && this.$route.meta.requiresWrite && !this.condoStore.hasWritePermission
    },
    section () {
      const store = this.condoStore
      if (!this.loaded || store.id !== this.$route.params.condoid) return null
      if (demo.office && this.$route.path.endsWith('/dashboard')) {
        return { name: demo.office.agency.brand, type: this.$t('office.commercial'),
          icon: demo.office.standalone ? 'mdi-account-tie-outline' : 'mdi-briefcase-outline',
          to: '/condominium/' + store.id + '/dashboard' }
      }
      return {
        name: store.properties.name,
        type: getEntityLabel(this.$t, store.properties, this.parent?.profile === 'professional' || !!demo.office),
        icon: getEntityIcon(store.properties),
        to: '/condominium/' + store.id + '/dashboard',
        parent: this.parent && {
          title: this.parent.name === store.properties.name ? this.$t('hoa.title') : this.parent.name,
          to: '/hoa/' + this.parent._id + '/dashboard'
        }
      }
    }
  },
  watch: {
    writeDenied (denied) {
      if (denied) this.$router.replace({ name: 'Expenses', params: { condoid: this.condoStore.id } })
    },
    '$route.params.condoid': {
      immediate: true,
      async handler (id, previous, onCleanup) {
        this.loaded = false
        this.parent = null
        if (!id) return
        let cancelled = false
        onCleanup(() => { cancelled = true })
        try {
          const condo = await CondominiumService.getCondo(id, true)
          if (cancelled) return
          this.condoStore.changeCondo(condo)
          this.loaded = true
          if (this.condoStore.canAudit && !profile) {
            const hoa = await CondominiumService.getCondoHOA(id)
            if (!cancelled) this.parent = hoa
          }
        } catch (error) {
          if (!cancelled) UIService.showRestError(error)
        }
      }
    }
  }
}
</script>

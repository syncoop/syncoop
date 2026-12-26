<template>
  <AppShell>
    <template v-slot:sidebar="{ opened, toggle }">
      <Sidebar :model-value="opened" @update:model-value="toggle" />
    </template>
    <DashboardContent v-if="condo" />
  </AppShell>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import AppShell from './AppShell.vue'
import DashboardContent from './Content.vue'
import Sidebar from './CondoSidebar.vue'

export default {
  components: {
    AppShell,
    DashboardContent,
    Sidebar
  },
  data: () => ({
    condo: undefined
  }),
  computed: {
    ...mapStores(useCondoStore)
  },
  mounted: function () {
    CondominiumService.getCondo(this.$route.params.condoid, true).then(
      (condo) => {
        this.condo = condo
        this.condoStore.changeCondo(condo)
      },
      UIService.showRestError
    )
  }
}
</script>

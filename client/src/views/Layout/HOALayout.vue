<template>
  <AppShell>
    <template v-slot:sidebar="{ opened, toggle }">
      <Sidebar :sections="sections" :model-value="opened" @update:model-value="toggle" />
    </template>
    <DashboardContent v-if="hoa" />
  </AppShell>
</template>

<script>
import { computed } from 'vue'
import HOAService from '@/services/HOAService'
import { officeSections } from '../HOA/officeText'
import UIService from '@/services/UIService'
import AppShell from './AppShell.vue'
import DashboardContent from './Content.vue'
import Sidebar from './HOASidebar.vue'

export default {
  components: {
    AppShell,
    DashboardContent,
    Sidebar
  },
  data: () => ({ hoa: null, sections: [] }),
  provide () {
    return {
      updateOffice: data => { this.sections = officeSections(data) },
      organisation: computed(() => this.hoa),
      section: computed(() => this.hoa && ({
        name: this.hoa.name, type: this.$t(this.hoa.personal ? 'hoa.personal_label' : 'hoa.title'), icon: this.hoa.personal ? 'mdi-account' : 'mdi-account-group',
        to: '/hoa/' + this.hoa._id + '/dashboard', hoa: this.hoa
      }))
    }
  },
  watch: {
    '$route.params.hoaid': {
      immediate: true,
      async handler (id, previous, onCleanup) {
        this.hoa = null
        this.sections = []
        if (!id) return
        let cancelled = false
        onCleanup(() => { cancelled = true })
        try {
          const hoa = await HOAService.getHOA(id)
          if (!cancelled) this.hoa = hoa
          if (!cancelled && hoa.profile === 'professional' && this.$route.name !== 'HOA Office') {
            const navigation = await HOAService.office(id, '/navigation')
            if (!cancelled) {
              this.sections = officeSections(navigation)
              if (navigation.agent && this.sections.includes('commercial') && this.$route.path === '/hoa/' + id + '/dashboard') {
                this.$router.replace({ name: 'HOA Office', params: { hoaid: id }, query: { section: 'commercial' } })
              }
            }
          }
        } catch (error) {
          if (!cancelled) UIService.showRestError(error)
        }
      }
    }
  }
}
</script>

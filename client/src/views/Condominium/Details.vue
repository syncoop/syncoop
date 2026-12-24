<template>
  <div>
    <v-tabs v-model="tab">
      <v-tab value="estates">
        {{ $t('condo.estatelist') }}
      </v-tab>
      <v-tab value="estatesets">
        {{ $t('condo.estatesetlist') }}
      </v-tab>
      <v-tab value="properties" v-if="condoStore.hasWritePermission">
        {{ $t('form.properties') }}
      </v-tab>
    </v-tabs>
    <v-tabs-window v-model="tab">
      <v-tabs-window-item value="estates">
        <Estates :condoid="$route.params.condoid" :readOnly="!condoStore.hasWritePermission" />
      </v-tabs-window-item>
      <v-tabs-window-item value="estatesets">
        <Estatesets :condoid="$route.params.condoid" :readOnly="!condoStore.hasWritePermission" />
      </v-tabs-window-item>
      <v-tabs-window-item value="properties" v-if="condoStore.hasWritePermission">
        <CondoForm :condoid="$route.params.condoid" />
      </v-tabs-window-item>
    </v-tabs-window>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import Estates from '../../components/Estates.vue'
import Estatesets from '../../components/Estatesets.vue'
import CondoForm from '../../components/form/CondominiumForm.vue'

export default {
  data: () => ({
    tab: 'estates'
  }),
  name: 'CondoDetails',
  components: {
    Estates,
    Estatesets,
    CondoForm
  },
  computed: {
    ...mapStores(useCondoStore)
  }
}
</script>

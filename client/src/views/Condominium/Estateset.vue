<template>
  <div>
    <v-tabs v-model="tab">
      <v-tab value="estates">
        {{ $t('condo.estatelist') }}
      </v-tab>
      <v-tab value="properties" v-if="condoStore.hasWritePermission">
        {{ $t('form.properties') }}
      </v-tab>
    </v-tabs>
    <v-tabs-window v-model="tab">
      <v-tabs-window-item value="estates">
        <Estates :condoid="$route.params.condoid" :estatesetid="$route.params.estatesetid" :readOnly="!condoStore.hasWritePermission" />
      </v-tabs-window-item>
      <v-tabs-window-item value="properties" v-if="condoStore.hasWritePermission">
        <EstatesetForm :condoid="$route.params.condoid" :estatesetid="$route.params.estatesetid" />
      </v-tabs-window-item>
    </v-tabs-window>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import Estates from '../../components/Estates.vue'
import EstatesetForm from '../../components/form/EstatesetForm.vue'

export default {
  data: () => ({
    tab: 'estates'
  }),
  name: 'Estateset',
  components: {
    Estates,
    EstatesetForm
  },
  computed: {
    ...mapStores(useCondoStore)
  }
}
</script>

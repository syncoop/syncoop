<template>
  <div>
    <BuildingPicture class="mb-4" :condoid="condoid" :target="$route.params.estatesetid" :picture="pictures[$route.params.estatesetid]" :search="searchPictures" :canWrite="condoStore.hasWritePermission" :height="260" @change="loadPictures" />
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
import pictures from '@/utils/pictures'
import BuildingPicture from '../../components/BuildingPicture.vue'
import Estates from '../../components/Estates.vue'
import EstatesetForm from '../../components/form/EstatesetForm.vue'

export default {
  data: () => ({
    tab: 'estates'
  }),
  name: 'Estateset',
  mixins: [pictures],
  components: {
    BuildingPicture,
    Estates,
    EstatesetForm
  },
  computed: {
    ...mapStores(useCondoStore),
    condoid () {
      return this.$route.params.condoid
    }
  },
  mounted: function () {
    this.loadPictures()
  }
}
</script>

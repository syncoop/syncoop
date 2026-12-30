<template>
  <div>
    <h3 class="text-headline-large mb-5">{{ $t('menu.condodetails') }}</h3>
    <v-tabs v-model="tab">
      <v-tab value="estates">
        {{ $t('condo.estatelist') }}
      </v-tab>
      <v-tab value="estatesets">
        {{ $t('condo.estatesetlist') }}
      </v-tab>
      <v-tab value="keys">
        {{ $t('sharekey.list') }}
      </v-tab>
      <v-tab v-if="condoStore.canAudit && !condoStore.isSCI" value="governance">{{ $t('ag.governance') }}</v-tab>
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
      <v-tabs-window-item value="keys">
        <ShareKeys :condoid="$route.params.condoid" :items="estates" :readOnly="!condoStore.hasWritePermission" />
      </v-tabs-window-item>
      <v-tabs-window-item v-if="condoStore.canAudit && !condoStore.isSCI" value="governance">
        <Governance :key="$route.params.condoid" :condoid="$route.params.condoid" :readonly="!condoStore.hasWritePermission" />
      </v-tabs-window-item>
      <v-tabs-window-item value="properties" v-if="condoStore.hasWritePermission">
        <CondoForm :condoid="$route.params.condoid" />
        <OrganisationTransfer :key="$route.params.condoid" :entity="condoStore.properties" />
      </v-tabs-window-item>
    </v-tabs-window>
  </div>
</template>

<script>
import OrganisationTransfer from '@/components/OrganisationTransfer.vue'
import Governance from '@/components/Governance.vue'
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import Estates from '../../components/Estates.vue'
import Estatesets from '../../components/Estatesets.vue'
import ShareKeys from '../../components/ShareKeys.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import CondoForm from '../../components/form/CondominiumForm.vue'

export default {
  data: () => ({
    tab: 'estates',
    estates: []
  }),
  name: 'CondoDetails',
  components: {
    OrganisationTransfer,
    Governance,
    Estates,
    Estatesets,
    CondoForm,
    ShareKeys
  },
  mounted: function () {
    if (this.condoStore.canAudit && this.$route.query.tab === 'governance') this.tab = 'governance'
    CondominiumService.getEstates(this.$route.params.condoid, undefined, true).then((estates) => {
      this.estates = estates.map(({ _id, num }) => ({ _id, label: this.$t('estate.title') + ' ' + num }))
    }, UIService.showRestError)
  },
  computed: {
    ...mapStores(useCondoStore)
  }
}
</script>

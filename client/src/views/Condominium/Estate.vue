<template>
  <div>
    <v-tabs v-model="tab">
      <v-tab value="summary">
        {{ $t('estate.summary') }}
      </v-tab>
      <v-tab value="history">
        {{ $t('estate.history') }}
      </v-tab>
      <v-tab value="sale" v-if="condoStore.hasWritePermission && !condoStore.isSCI">
        {{ $t('sale.title') }}
      </v-tab>
      <v-tab value="properties" v-if="condoStore.hasWritePermission">
        {{ $t('form.properties') }}
      </v-tab>
    </v-tabs>
    <PropertyMarket :can-estimate="condoStore.hasWritePermission" v-show="tab === 'summary' || tab === 'history'" :key="$route.params.estateid" lot :condoid="$route.params.condoid" :target="$route.params.estateid" />
    <v-tabs-window v-model="tab">
      <v-tabs-window-item value="summary">
        <EstateSummary :estate="estate" :readOnly="!condoStore.hasWritePermission" @change="refresh" />
      </v-tabs-window-item>
      <v-tabs-window-item value="history">
        <EstateHistory :estate="estate" />
      </v-tabs-window-item>
      <v-tabs-window-item value="sale" v-if="condoStore.hasWritePermission && !condoStore.isSCI">
        <EstateSales :condoid="$route.params.condoid" :estateid="$route.params.estateid" />
      </v-tabs-window-item>
      <v-tabs-window-item value="properties" v-if="condoStore.hasWritePermission">
        <EstateForm :condoid="$route.params.condoid" :estate="estate" />
      </v-tabs-window-item>
    </v-tabs-window>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import EstateSummary from '../../components/EstateSummary.vue'
import PropertyMarket from '@/components/PropertyMarket.vue'
import EstateHistory from '../../components/EstateHistory.vue'
import EstateSales from '../../components/EstateSales.vue'
import EstateForm from '../../components/form/EstateForm.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'Estate',
  components: {
    PropertyMarket,
    EstateSummary,
    EstateHistory,
    EstateSales,
    EstateForm
  },
  data: () => ({
    tab: 'summary',
    estate: {
      type: null,
      refs: {}
    }
  }),
  computed: {
    ...mapStores(useCondoStore)
  },
  mounted: function () {
    this.tab = this.$route.query.tab || 'summary'
    this.refresh()
  },
  methods: {
    refresh () {
      CondominiumService.getEstate(this.$route.params.condoid, this.$route.params.estateid, true).then(
        (estate) => {
          this.estate = estate
        },
        UIService.showRestError
      )
    }
  }
}
</script>

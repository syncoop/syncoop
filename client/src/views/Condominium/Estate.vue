<template>
  <div>
    <v-tabs>
      <v-tab href="#summary">
        {{ $t('estate.summary') }}
      </v-tab>
      <v-tab-item id="summary" key="summary">
        <EstateSummary :estate="estate" :readOnly="!$store.getters['condo/hasWritePermission']" />
      </v-tab-item>

      <v-tab href="#history">
        {{ $t('estate.history') }}
      </v-tab>
      <v-tab-item id="history" key="history">
        <EstateHistory :estate="estate" />
      </v-tab-item>

      <v-tab href="#properties" v-if="$store.getters['condo/hasWritePermission']">
        {{ $t('form.properties') }}
      </v-tab>
      <v-tab-item id="properties" key="properties" v-if="$store.getters['condo/hasWritePermission']">
        <EstateForm :condoid="$route.params.condoid" :estate="estate" />
      </v-tab-item>
    </v-tabs>
  </div>
</template>

<script>
import EstateSummary from '../../components/EstateSummary.vue'
import EstateHistory from '../../components/EstateHistory.vue'
import EstateForm from '../../components/form/EstateForm.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'Estate',
  components: {
    EstateSummary,
    EstateHistory,
    EstateForm
  },
  data: () => ({
    estate: {
      type: null,
      refs: {}
    }
  }),
  mounted: function () {
    CondominiumService.getEstate(this.$route.params.condoid, this.$route.params.estateid, true).then(
      (estate) => {
        this.estate = estate
      },
      UIService.showRestError
    )
  }
}
</script>

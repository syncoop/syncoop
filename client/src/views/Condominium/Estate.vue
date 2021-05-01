<template>
  <div>
    <v-tabs>
      <v-tab href="#summary">
        {{ $t('estate.summary') }}
      </v-tab>
      <v-tab-item id="summary" key="summary">
        <EstateSummary :estate="estate" />
      </v-tab-item>

      <v-tab href="#history">
        {{ $t('estate.history') }}
      </v-tab>
      <v-tab-item id="history" key="history">
        <EstateHistory :estate="estate" />
      </v-tab-item>

      <v-tab href="#properties">
        {{ $t('form.properties') }}
      </v-tab>
      <v-tab-item id="properties" key="properties">
        <EstateForm :condoid="$route.params.condoid" :estate="estate" />
      </v-tab-item>
    </v-tabs>
    <v-snackbar v-model="showError">{{ latestError }}</v-snackbar>
  </div>
</template>

<script>
import EstateSummary from '../../components/EstateSummary.vue'
import EstateHistory from '../../components/EstateHistory.vue'
import EstateForm from '../../components/form/EstateForm.vue'
import CondominiumService from '@/services/CondominiumService'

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
    },
    showError: false,
    latestError: null
  }),
  mounted: function () {
    CondominiumService.getEstate(this.$route.params.condoid, this.$route.params.estateid, true).then(
      (estate) => {
        this.estate = estate
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  }
}
</script>

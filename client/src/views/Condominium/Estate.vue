<template>
  <div>
    <md-tabs>
      <md-tab id="tab-summary" :md-label="$t('estate.summary')">
        <EstateSummary :estate="estate" />
      </md-tab>
      <md-tab id="tab-owners" :md-label="$t('estate.history')">
        <EstateHistory :estate="estate" />
      </md-tab>
      <md-tab id="tab-edit" :md-label="$t('form.properties')">
        <EstateForm :condoid="$route.params.condoid" :estate="estate" />
      </md-tab>
    </md-tabs>
    <md-snackbar :md-active.sync="showError">{{ latestError }}</md-snackbar>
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

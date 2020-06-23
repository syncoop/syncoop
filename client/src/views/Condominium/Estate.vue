<template>
  <div>
    <md-tabs>
      <md-tab id="tab-summary" :md-label="$t('estate.summary')">
        <EstateSummary :condoid="$route.params.condoid" :estateid="$route.params.estateid" />
      </md-tab>
      <md-tab id="tab-owners" :md-label="$t('estate.owners')">
        <EstateOwners :condoid="$route.params.condoid" :estateid="$route.params.estateid" />
      </md-tab>
      <md-tab id="tab-edit" :md-label="$t('form.properties')">
        <EstateForm :condoid="$route.params.condoid" :estateid="$route.params.estateid" />
      </md-tab>
    </md-tabs>
  </div>
</template>

<script>
import EstateSummary from '../../components/EstateSummary.vue'
import EstateOwners from '../../components/EstateOwners.vue'
import EstateForm from '../../components/form/EstateForm.vue'

export default {
  name: 'Estate',
  components: {
    EstateSummary,
    EstateOwners,
    EstateForm
  }
}
</script>

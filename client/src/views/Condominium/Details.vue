<template>
  <div>
    <md-tabs>
      <md-tab id="tab-estates" :md-label="$t('condo.estatelist')">
        <Estates :condoid="$route.params.condoid" />
      </md-tab>
      <md-tab id="tab-estatesets" :md-label="$t('condo.estatesetlist')">
        <Estatesets :condoid="$route.params.condoid" />
      </md-tab>
      <md-tab id="tab-edit" :md-label="$t('form.properties')">
        <CondoForm :condoid="$route.params.condoid" />
      </md-tab>
    </md-tabs>
  </div>
</template>

<script>
import Estates from '../../components/Estates.vue'
import Estatesets from '../../components/Estatesets.vue'
import CondoForm from '../../components/form/CondominiumForm.vue'

export default {
  name: 'CondoDetails',
  components: {
    Estates,
    Estatesets,
    CondoForm
  }
}
</script>

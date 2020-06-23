<template>
  <div>
    <md-tabs>
      <md-tab id="tab-estates" :md-label="$t('condo.estatelist')">
        <Estates :condoid="$route.params.condoid" :estatesetid="$route.params.estatesetid" />
      </md-tab>
      <md-tab id="tab-edit" :md-label="$t('form.properties')">
        <EstatesetForm :condoid="$route.params.condoid" :estatesetid="$route.params.estatesetid" />
      </md-tab>
    </md-tabs>
  </div>
</template>

<script>
import Estates from '../../components/Estates.vue'
import EstatesetForm from '../../components/form/EstatesetForm.vue'

export default {
  name: 'Estateset',
  components: {
    Estates,
    EstatesetForm
  }
}
</script>

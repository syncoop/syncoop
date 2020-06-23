<template>
  <div>
    <h1>{{ $t('hoa.title') }} {{ $t('menu.dashboard') }}</h1>
    <md-tabs>
      <md-tab id="tab-condominiums" :md-label="$t('condo.title')">
        <Condominiums :hoaid='$route.params.hoaid' />
      </md-tab>
      <md-tab id="tab-edit" :md-label="$t('form.properties')">
        <HOAForm :hoaid="$route.params.hoaid" />
      </md-tab>
    </md-tabs>
  </div>
</template>
<script>
import Condominiums from '../../components/Condominiums.vue'
import HOAForm from '../../components/form/HOAForm.vue'

export default {
  components: {
    Condominiums,
    HOAForm
  }
}
</script>

<template>
  <div>
    <h1>{{ $t('hoa.title') }} {{ $t('menu.settings') }}</h1>
    <md-tabs>
      <md-tab id="tab-condominiums" :md-label="$t('hoa.users')">

      </md-tab>
      <md-tab id="tab-edit" :md-label="$t('form.properties')">
        <HOAForm :hoaid="$route.params.hoaid" />
      </md-tab>
    </md-tabs>
  </div>
</template>
<script>
import HOAForm from '../../components/form/HOAForm.vue'

export default {
  components: {
    HOAForm
  }
}
</script>

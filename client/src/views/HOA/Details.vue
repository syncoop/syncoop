<template>
  <div>
    <md-tabs>
      <md-tab id="tab-estates" :md-label="$t('hoa.estatelist')">
        <HOAEstates :hoaid="$route.params.hoaid" />
      </md-tab>
      <md-tab id="tab-estatesets" :md-label="$t('hoa.estatesetlist')">
      </md-tab>
      <md-tab id="tab-edit" :md-label="$t('hoa.properties')">
        <HOAProperties :hoaid="$route.params.hoaid" />
      </md-tab>
    </md-tabs>
  </div>
</template>

<script>
import HOAEstates from '../../components/HOAEstates.vue'
import HOAProperties from '../../components/HOAProperties.vue'

export default {
  name: 'HOADetails',
  components: {
    HOAEstates,
    HOAProperties
  }
}
</script>

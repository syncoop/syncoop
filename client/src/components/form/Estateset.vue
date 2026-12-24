<template>
  <div>
    <v-select v-model="estateset.type" :label="$t('estateset.type')"
      :items="estatesetTypes" item-title="label" item-value="value" :rules="$rules('required', $t('estateset.type'))"></v-select>

    <Address :address="estateset.address" />
  </div>
</template>

<script>
import Address from './Address.vue'

export default {
  name: 'Estateset',
  components: {
    Address
  },
  props: ['estateset'],
  data: () => ({
    estatesetTypes: []
  }),
  mounted: function () {
    this.estatesetTypes = [
      { label: this.$t('estateset.type_house'), value: 'house' },
      { label: this.$t('estateset.type_building'), value: 'building' },
      { label: this.$t('estateset.type_parking'), value: 'parking' }
    ]
  }
}
</script>

<template>
  <div>
    <validation-provider :name="$t('estateset.type')" rules="required" v-slot="{ errors }">
      <v-select v-model="estateset.type" :label="$t('estateset.type')"
        :items="estatesetTypes" item-text="label" item-value="value" :error-messages="errors"></v-select>
    </validation-provider>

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
